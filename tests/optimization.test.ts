import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import {
  fromUnitVector,
  greatCircleDistanceMeters,
  isValidGeoPoint,
  sphericalMean,
  summarizeDistances,
  toUnitVector,
} from '@/lib/locations/optimization/geo'
import { solveGeometricMedian } from '@/lib/locations/optimization/geometric-median'
import { solveMinimax } from '@/lib/locations/optimization/minimax'
import { calculateRoomOptimization } from '@/lib/locations/optimization/service'
import type { GeoPoint } from '@/lib/locations/optimization/types'
import {
  upsertParticipantLocation,
  withdrawParticipantLocation,
} from '@/lib/locations/service'
import {
  closeRoomForHost,
  createRoomForUser,
  joinRoomByPin,
} from '@/lib/rooms/service'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Opt ${tag}`,
    username: `o_${tag}_${suffix}`.slice(0, 20),
    email: `opt-${suffix}@example.com`,
  })
  createdProfileIds.push(id)
  return id
}

after(async () => {
  if (createdRoomIds.length > 0) {
    await db.delete(rooms).where(inArray(rooms.id, createdRoomIds))
  }
  if (createdProfileIds.length > 0) {
    await db.delete(profiles).where(inArray(profiles.id, createdProfileIds))
  }
})

function assertValidAndConsistent(
  points: GeoPoint[],
  result: {
    latitude: number
    longitude: number
    totalDistanceMeters: number
    averageDistanceMeters: number
    maxDistanceMeters: number
  }
) {
  assert.equal(isValidGeoPoint(result), true)
  const recomputed = summarizeDistances(result, points)
  assert.ok(result.totalDistanceMeters >= 0)
  assert.ok(result.averageDistanceMeters >= 0)
  assert.ok(result.maxDistanceMeters >= 0)
  assert.ok(Math.abs(result.totalDistanceMeters - recomputed.totalDistanceMeters) <= 2)
  assert.ok(Math.abs(result.maxDistanceMeters - recomputed.maxDistanceMeters) <= 2)
}

describe('Geospatial Optimization Solvers', () => {
  it('solves 2-point and symmetric 3-point configurations accurately and deterministically', () => {
    const two: GeoPoint[] = [
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 10 },
    ]
    const gmTwo = solveGeometricMedian(two)
    const mmTwo = solveMinimax(two)
    assertValidAndConsistent(two, gmTwo.metrics)
    assertValidAndConsistent(two, mmTwo.metrics)
    assert.ok(Math.abs(gmTwo.metrics.latitude) < 0.01)
    assert.ok(Math.abs(gmTwo.metrics.longitude - 5) < 0.01)
    assert.ok(Math.abs(mmTwo.metrics.longitude - 5) < 0.01)

    // Symmetric triangle around (0, 0)
    const tri: GeoPoint[] = [
      { latitude: 1, longitude: 0 },
      { latitude: -0.5, longitude: 0.866 },
      { latitude: -0.5, longitude: -0.866 },
    ]
    const gmTri1 = solveGeometricMedian(tri)
    const gmTri2 = solveGeometricMedian(tri)
    const mmTri = solveMinimax(tri)
    assertValidAndConsistent(tri, gmTri1.metrics)
    assertValidAndConsistent(tri, mmTri.metrics)
    assert.equal(gmTri1.metrics.latitude, gmTri2.metrics.latitude)
    assert.equal(gmTri1.metrics.longitude, gmTri2.metrics.longitude)
    assert.ok(Math.abs(gmTri1.metrics.latitude) < 0.05)
    assert.ok(Math.abs(gmTri1.metrics.longitude) < 0.05)
    assert.ok(Math.abs(mmTri.metrics.latitude) < 0.05)
    assert.ok(Math.abs(mmTri.metrics.longitude) < 0.05)
  })

  it('handles clustered 4-point and unevenly distributed locations with non-increasing objectives', () => {
    // 3 participants clustered near (19.07, 72.87), 1 far at (28.61, 77.20)
    const points: GeoPoint[] = [
      { latitude: 19.076, longitude: 72.8777 },
      { latitude: 19.08, longitude: 72.88 },
      { latitude: 19.072, longitude: 72.875 },
      { latitude: 28.6139, longitude: 77.209 },
    ]
    const initPt = fromUnitVector(sphericalMean(points.map(toUnitVector)).point)
    const initSummary = summarizeDistances(initPt, points)

    const gm = solveGeometricMedian(points)
    const mm = solveMinimax(points)
    assertValidAndConsistent(points, gm.metrics)
    assertValidAndConsistent(points, mm.metrics)

    // Geometric median must not increase total distance vs initial candidate
    assert.ok(gm.metrics.totalDistanceMeters <= initSummary.totalDistanceMeters + 2)
    // Minimax must not increase max distance vs initial candidate and should be <= GM max
    assert.ok(mm.metrics.maxDistanceMeters <= initSummary.maxDistanceMeters + 2)
    assert.ok(mm.metrics.maxDistanceMeters <= gm.metrics.maxDistanceMeters + 2)
  })

  it('handles duplicate coordinates, identical points, date-line crossing, high latitudes, and antipodal warning', () => {
    const identical: GeoPoint[] = [
      { latitude: 35.6762, longitude: 139.6503 },
      { latitude: 35.6762, longitude: 139.6503 },
      { latitude: 35.6762, longitude: 139.6503 },
    ]
    const gmId = solveGeometricMedian(identical)
    const mmId = solveMinimax(identical)
    assert.equal(gmId.metrics.totalDistanceMeters, 0)
    assert.equal(mmId.metrics.maxDistanceMeters, 0)

    // Date-line crossing: +179 and -179 should meet near +/-180, NOT 0
    const dateLine: GeoPoint[] = [
      { latitude: 10, longitude: 179 },
      { latitude: 10, longitude: -179 },
      { latitude: 10.5, longitude: 179.5 },
    ]
    const gmDL = solveGeometricMedian(dateLine)
    const mmDL = solveMinimax(dateLine)
    assertValidAndConsistent(dateLine, gmDL.metrics)
    assertValidAndConsistent(dateLine, mmDL.metrics)
    assert.ok(Math.abs(gmDL.metrics.longitude) > 175)
    assert.ok(Math.abs(mmDL.metrics.longitude) > 175)

    // High latitude
    const highLat: GeoPoint[] = [
      { latitude: 78.2232, longitude: 15.6267 },
      { latitude: 78.92, longitude: 11.93 },
      { latitude: 77.5, longitude: 18.0 },
    ]
    assertValidAndConsistent(highLat, solveGeometricMedian(highLat).metrics)
    assertValidAndConsistent(highLat, solveMinimax(highLat).metrics)

    // Antipodal pair triggers nonUnique warning without NaN
    const antipodal: GeoPoint[] = [
      { latitude: 0, longitude: 0 },
      { latitude: 0, longitude: 180 },
    ]
    const gmAnti = solveGeometricMedian(antipodal)
    const mmAnti = solveMinimax(antipodal)
    assert.equal(gmAnti.nonUnique, true)
    assert.equal(mmAnti.nonUnique, true)
    assert.ok(gmAnti.warnings.length > 0)
    assert.ok(greatCircleDistanceMeters(antipodal[0], gmAnti.metrics) > 9_000_000)
  })

  it('handles convergence limit cleanly when maxIterations is 1', () => {
    const pts: GeoPoint[] = [
      { latitude: 19.076, longitude: 72.8777 },
      { latitude: 21.1458, longitude: 79.0882 },
      { latitude: 28.6139, longitude: 77.209 },
    ]
    const limited = solveGeometricMedian(pts, { maxIterations: 1, toleranceRad: 1e-12 })
    assertValidAndConsistent(pts, limited.metrics)
    assert.equal(limited.metrics.converged, false)
    assert.ok(limited.warnings.length > 0)
  })
})

describe('Room Optimization Service & Authorization', () => {
  it('enforces membership, active room state, minimum participants, and reflects location updates/withdrawals', async () => {
    const hostId = await createTestUser('host')
    const memberId = await createTestUser('mem')
    const outsiderId = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    await joinRoomByPin(memberId, created.pin)

    // 0 locations -> rejected
    const zeroOpt = await calculateRoomOptimization(created.roomId, hostId)
    assert.equal(zeroOpt.ok, false)
    if (!zeroOpt.ok) assert.equal(zeroOpt.status, 400)

    // 1 location -> rejected
    await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 19.076,
      longitude: 72.8777,
      source: 'map_selection',
    })
    const oneOpt = await calculateRoomOptimization(created.roomId, hostId)
    assert.equal(oneOpt.ok, false)

    // 2 locations -> succeeds
    await upsertParticipantLocation(created.roomId, memberId, {
      latitude: 18.5204,
      longitude: 73.8567,
      source: 'map_selection',
    })

    // Non-member rejected with 404
    const outsiderOpt = await calculateRoomOptimization(
      created.roomId,
      outsiderId
    )
    assert.equal(outsiderOpt.ok, false)
    if (!outsiderOpt.ok) assert.equal(outsiderOpt.status, 404)

    const okOpt = await calculateRoomOptimization(created.roomId, memberId)
    assert.equal(okOpt.ok, true)
    if (!okOpt.ok) return
    assert.equal(okOpt.result.participantCount, 2)
    assert.equal(okOpt.result.participants.length, 2)

    // Update member location -> result updates
    await upsertParticipantLocation(created.roomId, memberId, {
      latitude: 28.6139,
      longitude: 77.209,
      source: 'address_search',
    })
    const updatedOpt = await calculateRoomOptimization(created.roomId, hostId)
    assert.equal(updatedOpt.ok, true)
    if (updatedOpt.ok) {
      assert.notEqual(
        updatedOpt.result.geometricMedian.latitude,
        okOpt.result.geometricMedian.latitude
      )
    }

    // Withdraw location -> drops back below 2 -> rejected
    await withdrawParticipantLocation(created.roomId, memberId)
    const afterWithdraw = await calculateRoomOptimization(created.roomId, hostId)
    assert.equal(afterWithdraw.ok, false)

    // Closed room rejected
    await upsertParticipantLocation(created.roomId, memberId, {
      latitude: 28.6139,
      longitude: 77.209,
      source: 'map_selection',
    })
    await closeRoomForHost(created.roomId, hostId)
    const closedOpt = await calculateRoomOptimization(created.roomId, hostId)
    assert.equal(closedOpt.ok, false)
    if (!closedOpt.ok) assert.equal(closedOpt.status, 400)
  })
})
