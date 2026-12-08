import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'
import type { ParticipantLocationInfo } from '@/lib/locations/service'
import {
  buildParticipantConnections,
  unwrapAntimeridianSegment,
} from '@/lib/locations/venues/map-lines'

describe('Map Participant-to-Midpoint Connections', () => {
  it('returns empty connections when optimization or locations are missing', () => {
    assert.deepEqual(buildParticipantConnections([], null), [])
    assert.deepEqual(buildParticipantConnections([], undefined), [])
  })

  it('builds GM and MM lines using API distances and skips coincident coordinates', () => {
    const locations: ParticipantLocationInfo[] = [
      {
        userId: 'u1',
        fullName: 'Asha',
        username: 'asha',
        latitude: 19.076,
        longitude: 72.8777,
        source: 'map_selection',
        accuracyMeters: null,
        label: null,
        updatedAt: '2026-12-08T00:00:00.000Z',
      },
      {
        userId: 'u2',
        fullName: 'Vikram',
        username: 'vikram',
        latitude: 18.5204,
        longitude: 73.8567,
        source: 'current_location',
        accuracyMeters: 15,
        label: null,
        updatedAt: '2026-12-08T00:00:00.000Z',
      },
    ]

    const optimization: RoomOptimizationResult = {
      roomId: '00000000-0000-0000-0000-000000000001',
      participantCount: 2,
      calculatedAt: '2026-12-08T00:00:00.000Z',
      algorithms: {
        geometricMedian: 'spherical-weiszfeld-vardi-zhang',
        minimax: 'spherical-subgradient-1-center',
      },
      convergenceStatus: 'converged',
      warnings: [],
      geometricMedian: {
        latitude: 19.076,
        longitude: 72.8777,
        totalDistanceMeters: 120000,
        averageDistanceMeters: 60000,
        maxDistanceMeters: 120000,
        iterations: 0,
        converged: true,
      },
      minimax: {
        latitude: 18.7982,
        longitude: 73.3672,
        totalDistanceMeters: 120000,
        averageDistanceMeters: 60000,
        maxDistanceMeters: 60000,
        iterations: 0,
        converged: true,
      },
      participants: [
        {
          userId: 'u1',
          fullName: 'Asha',
          username: 'asha',
          geometricMedianDistanceMeters: 0,
          minimaxDistanceMeters: 60000,
        },
        {
          userId: 'u2',
          fullName: 'Vikram',
          username: 'vikram',
          geometricMedianDistanceMeters: 120000,
          minimaxDistanceMeters: 60000,
        },
      ],
    }

    const lines = buildParticipantConnections(locations, optimization)
    assert.equal(lines.length, 2)
    // u1 coincides with GM -> gmPositions is null, mmPositions is present
    assert.equal(lines[0].gmPositions, null)
    assert.ok(lines[0].mmPositions)
    assert.equal(lines[0].gmDistanceMeters, 0)
    assert.equal(lines[0].mmDistanceMeters, 60000)

    assert.ok(lines[1].gmPositions)
    assert.ok(lines[1].mmPositions)
    assert.equal(lines[1].gmDistanceMeters, 120000)
  })

  it('unwraps antimeridian crossings so lines take the shortest path', () => {
    const [, to] = unwrapAntimeridianSegment([10, 179], [10, -179])
    assert.equal(to[1], 181)

    const [, toWest] = unwrapAntimeridianSegment([10, -179], [10, 179])
    assert.equal(toWest[1], -181)
  })
})
