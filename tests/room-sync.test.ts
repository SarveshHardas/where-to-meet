import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { inArray, sql } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { calculateRoomOptimization } from '@/lib/locations/optimization/service'
import {
  getAuthorizedRoomLocations,
  upsertParticipantLocation,
  withdrawParticipantLocation,
} from '@/lib/locations/service'
import { discoverVenuesForRoom } from '@/lib/locations/venues/service'
import type { RawProviderVenue, VenueProvider } from '@/lib/locations/venues/types'
import {
  createRoomForUser,
  getAuthorizedRoom,
  joinRoomByPin,
  leaveRoomForUser,
} from '@/lib/rooms/service'
import { getPersistedRoomState } from '@/lib/rooms/state'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Sync ${tag}`,
    username: `s_${tag.toLowerCase()}_${suffix}`.slice(0, 20),
    email: `sync-${suffix}@example.com`,
  })
  createdProfileIds.push(id)
  return id
}

function createMockVenueProvider(
  namePrefix: string
): { provider: VenueProvider; getCallCount: () => number } {
  let calls = 0
  const provider: VenueProvider = {
    id: 'geoapify_places',
    async searchNearby(params) {
      calls += 1
      const center = params.centers[0]
      const cat = params.categories[0] ?? 'cafe'
      const venue: RawProviderVenue = {
        providerPlaceId: `mock-${namePrefix}-${cat}-${calls}`,
        name: `${namePrefix} ${cat}`,
        category: cat,
        latitude: center.latitude + 0.001,
        longitude: center.longitude + 0.001,
        address: '100 Sync Street',
        rating: null,
        reviewCount: null,
        priceLevel: null,
        website: null,
        phone: null,
        openingHours: null,
        isOpen: null,
        imageUrl: null,
        sourceAttribution: 'Geoapify',
      }
      return [venue]
    },
  }
  return { provider, getCallCount: () => calls }
}

after(async () => {
  if (createdRoomIds.length > 0) {
    await db.delete(rooms).where(inArray(rooms.id, createdRoomIds))
  }
  if (createdProfileIds.length > 0) {
    await db.delete(profiles).where(inArray(profiles.id, createdProfileIds))
  }
})

describe('Stage 8.3 — Room-Wide State Sync, Auto-Recalculation & Shared Venues', () => {
  it('auto-recalculates optimization on location mutations, persists shared state for members without locations, and resets when < 2 locations', async () => {
    const hostId = await createTestUser('host')
    const memberAId = await createTestUser('memA')
    const memberBId = await createTestUser('memB')
    const outsiderId = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    const joinA = await joinRoomByPin(memberAId, created.pin)
    const joinB = await joinRoomByPin(memberBId, created.pin)
    assert.equal(joinA.ok, true)
    assert.equal(joinB.ok, true)

    // Outsider cannot read room or optimization
    assert.equal(await getAuthorizedRoom(created.roomId, outsiderId), null)
    assert.equal(
      await getAuthorizedRoomLocations(created.roomId, outsiderId),
      null
    )
    const outsiderOpt = await calculateRoomOptimization(
      created.roomId,
      outsiderId
    )
    assert.equal(outsiderOpt.ok, false)

    // Initial state before locations
    const initial = await getPersistedRoomState(created.roomId)
    assert.equal(initial.locationRevision, 0)
    assert.equal(initial.optimizationStatus, 'idle')
    assert.equal(initial.optimization, null)

    // 1st location -> insufficient
    const loc1 = await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 28.6139,
      longitude: 77.209,
      source: 'map_selection',
      label: 'Host Pin',
    })
    assert.equal(loc1.ok, true)

    const afterFirst = await getPersistedRoomState(created.roomId)
    assert.equal(afterFirst.locationRevision, 1)
    assert.equal(afterFirst.optimizationStatus, 'insufficient')
    assert.equal(afterFirst.optimization, null)

    // 2nd location -> auto-recalculated & ready
    const loc2 = await upsertParticipantLocation(created.roomId, memberAId, {
      latitude: 28.5355,
      longitude: 77.391,
      source: 'map_selection',
      label: 'Member A Pin',
    })
    assert.equal(loc2.ok, true)

    // Member B (who has NOT shared a location) reads persisted room state
    const afterSecond = await getPersistedRoomState(created.roomId)
    assert.equal(afterSecond.locationRevision, 2)
    assert.equal(afterSecond.optimizationStatus, 'ready')
    assert.equal(afterSecond.optimizationRevision, 2)
    assert.ok(afterSecond.optimization)
    assert.equal(afterSecond.optimization.participantCount, 2)
    const firstGmLat = afterSecond.optimization.geometricMedian.latitude

    // Member A moves location -> auto-recalculates to new coordinates
    const loc2Updated = await upsertParticipantLocation(
      created.roomId,
      memberAId,
      {
        latitude: 28.4595,
        longitude: 77.0266,
        source: 'map_selection',
        label: 'Member A Moved',
      }
    )
    assert.equal(loc2Updated.ok, true)

    const afterMove = await getPersistedRoomState(created.roomId)
    assert.equal(afterMove.locationRevision, 3)
    assert.equal(afterMove.optimizationStatus, 'ready')
    assert.equal(afterMove.optimizationRevision, 3)
    assert.ok(afterMove.optimization)
    assert.notEqual(afterMove.optimization.geometricMedian.latitude, firstGmLat)

    // Member A withdraws -> < 2 locations -> insufficient & cleared optimization
    const withdrawn = await withdrawParticipantLocation(
      created.roomId,
      memberAId
    )
    assert.equal(withdrawn.ok, true)

    const afterWithdraw = await getPersistedRoomState(created.roomId)
    assert.equal(afterWithdraw.locationRevision, 4)
    assert.equal(afterWithdraw.optimizationStatus, 'insufficient')
    assert.equal(afterWithdraw.optimization, null)

    // Re-add Member A, then Member A leaves room -> cleared optimization
    const loc2Readd = await upsertParticipantLocation(
      created.roomId,
      memberAId,
      {
        latitude: 28.5355,
        longitude: 77.391,
        source: 'map_selection',
      }
    )
    assert.equal(loc2Readd.ok, true)
    assert.equal(
      (await getPersistedRoomState(created.roomId)).optimizationStatus,
      'ready'
    )

    const left = await leaveRoomForUser(created.roomId, memberAId)
    assert.equal(left.ok, true)
    const afterLeave = await getPersistedRoomState(created.roomId)
    assert.equal(afterLeave.optimizationStatus, 'insufficient')
    assert.equal(afterLeave.optimization, null)
  })

  it('shares venue discovery across members, supports category switching, and invalidates on location changes', async () => {
    const hostId = await createTestUser('vhost')
    const memberId = await createTestUser('vmem')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    await joinRoomByPin(memberId, created.pin)

    // Concurrent location submissions
    const [r1, r2] = await Promise.all([
      upsertParticipantLocation(created.roomId, hostId, {
        latitude: 28.6139,
        longitude: 77.209,
        source: 'map_selection',
      }),
      upsertParticipantLocation(created.roomId, memberId, {
        latitude: 28.5355,
        longitude: 77.391,
        source: 'map_selection',
      }),
    ])
    assert.equal(r1.ok, true)
    assert.equal(r2.ok, true)

    const stateBeforeVenues = await getPersistedRoomState(created.roomId)
    assert.equal(stateBeforeVenues.locationRevision, 2)
    assert.equal(stateBeforeVenues.optimizationStatus, 'ready')
    assert.equal(stateBeforeVenues.optimizationRevision, 2)
    assert.equal(stateBeforeVenues.optimization?.participantCount, 2)

    // Host discovers food_beverage venues
    const mock1 = createMockVenueProvider('SyncSpot')
    const v1 = await discoverVenuesForRoom(
      created.roomId,
      hostId,
      'food_beverage',
      { provider: mock1.provider, useCache: false }
    )
    assert.equal(v1.ok, true)
    if (!v1.ok) return
    assert.equal(v1.result.venues.length, 1)
    assert.equal(mock1.getCallCount(), 1)

    // Member reads same category -> served from persisted room_states without calling provider
    const throwingProvider: VenueProvider = {
      id: 'geoapify_places',
      async searchNearby() {
        throw new Error('Should not call provider when room_states is current')
      },
    }
    const v2 = await discoverVenuesForRoom(
      created.roomId,
      memberId,
      'food_beverage',
      { provider: throwingProvider }
    )
    assert.equal(v2.ok, true)
    if (!v2.ok) return
    assert.equal(v2.result.venues[0]?.name, v1.result.venues[0]?.name)

    // Member switches category -> updates shared room state
    const mock2 = createMockVenueProvider('ParkSpot')
    const v3 = await discoverVenuesForRoom(
      created.roomId,
      memberId,
      'outdoor_recreation',
      { provider: mock2.provider, useCache: false }
    )
    assert.equal(v3.ok, true)
    const persistedVenues = await getPersistedRoomState(created.roomId)
    assert.equal(persistedVenues.venueCategory, 'outdoor_recreation')
    assert.equal(persistedVenues.venuesRevision, persistedVenues.locationRevision)
    assert.equal(persistedVenues.venuesResult?.categoryFilter, 'outdoor_recreation')

    // Host moves location -> locationRevision advances, invalidating venuesRevision
    await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 28.65,
      longitude: 77.22,
      source: 'map_selection',
    })
    const afterLocChange = await getPersistedRoomState(created.roomId)
    assert.equal(afterLocChange.locationRevision, 3)
    assert.notEqual(
      afterLocChange.venuesRevision,
      afterLocChange.locationRevision
    )
    assert.equal(afterLocChange.optimizationStatus, 'ready')
    assert.equal(afterLocChange.optimizationRevision, 3)
  })

  it('grants SELECT to authenticated on Realtime-published room tables so postgres_changes RLS evaluation succeeds', async () => {
    const res = await db.execute(sql`
      SELECT
        has_table_privilege('authenticated', 'public.rooms', 'SELECT') AS rooms_select,
        has_table_privilege('authenticated', 'public.room_members', 'SELECT') AS members_select,
        has_table_privilege('authenticated', 'public.participant_locations', 'SELECT') AS locations_select,
        has_table_privilege('authenticated', 'public.room_states', 'SELECT') AS states_select
    `)
    const row = res.rows[0] as Record<string, boolean> | undefined
    assert.ok(row)
    assert.equal(row.rooms_select, true)
    assert.equal(row.members_select, true)
    assert.equal(row.locations_select, true)
    assert.equal(row.states_select, true)
  })
})
