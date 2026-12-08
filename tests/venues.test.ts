import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { upsertParticipantLocation } from '@/lib/locations/service'
import { mapOsmTagsToCategory } from '@/lib/locations/venues/categories'
import {
  buildOverpassQuery,
  OverpassVenueProvider,
  parseOverpassElements,
  VenueProviderError,
} from '@/lib/locations/venues/overpass-provider'
import {
  buildVenueCacheKey,
  discoverVenuesForRoom,
  EXPANDED_VENUE_RADIUS_METERS,
  INITIAL_VENUE_RADIUS_METERS,
  normalizeAndDeduplicateVenues,
} from '@/lib/locations/venues/service'
import type {
  RawProviderVenue,
  VenueCategory,
  VenueProvider,
} from '@/lib/locations/venues/types'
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
    fullName: `Ven ${tag}`,
    username: `v_${tag}_${suffix}`.slice(0, 20),
    email: `ven-${suffix}@example.com`,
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

describe('Overpass Venue Provider (Mocked)', () => {
  it('maps OSM tags to supported categories and parses valid elements while skipping malformed ones', () => {
    assert.equal(mapOsmTagsToCategory({ amenity: 'cafe' }), 'cafe')
    assert.equal(mapOsmTagsToCategory({ shop: 'mall' }), 'mall')
    assert.equal(mapOsmTagsToCategory({ leisure: 'park' }), 'park')
    assert.equal(mapOsmTagsToCategory({ amenity: 'toilets' }), null)

    const allowed = new Set<VenueCategory>(['cafe', 'park', 'restaurant'])
    const parsed = parseOverpassElements(
      [
        {
          type: 'node',
          id: 101,
          lat: 19.076,
          lon: 72.8777,
          tags: {
            name: 'Corner Roasters',
            amenity: 'cafe',
            'addr:street': 'MG Road',
            'addr:city': 'Mumbai',
            opening_hours: '08:00-22:00',
          },
        },
        {
          type: 'way',
          id: 202,
          center: { lat: 19.078, lon: 72.879 },
          tags: { name: 'Central Park', leisure: 'park' },
        },
        // Malformed: missing name
        { type: 'node', id: 303, lat: 19.07, lon: 72.87, tags: { amenity: 'cafe' } },
        // Malformed: invalid lat
        {
          type: 'node',
          id: 404,
          lat: 120,
          lon: 72.87,
          tags: { name: 'Bad Lat', amenity: 'cafe' },
        },
        // Unsupported category
        {
          type: 'node',
          id: 505,
          lat: 19.07,
          lon: 72.87,
          tags: { name: 'Random ATM', amenity: 'atm' },
        },
      ],
      allowed
    )

    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].providerPlaceId, 'node/101')
    assert.equal(parsed[0].address, 'MG Road, Mumbai')
    assert.equal(parsed[0].rating, null)
    assert.equal(parsed[1].providerPlaceId, 'way/202')
  })

  it('handles empty responses, 429 rate limits, timeouts, and invalid JSON', async () => {
    const emptyProvider = new OverpassVenueProvider(
      async () => new Response(JSON.stringify({ elements: [] }), { status: 200 })
    )
    const emptyRes = await emptyProvider.searchNearby({
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categories: ['cafe'],
      limit: 10,
    })
    assert.deepEqual(emptyRes, [])

    const rateProvider = new OverpassVenueProvider(
      async () => new Response('rate limited', { status: 429 })
    )
    await assert.rejects(
      rateProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError && err.statusCode === 429
    )

    const timeoutProvider = new OverpassVenueProvider(async () => {
      const e = new Error('Timed out')
      e.name = 'TimeoutError'
      throw e
    })
    await assert.rejects(
      timeoutProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError && err.statusCode === 504
    )

    const badJsonProvider = new OverpassVenueProvider(
      async () => new Response('not-json', { status: 200 })
    )
    await assert.rejects(
      badJsonProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError && err.statusCode === 502
    )
  })

  it('builds compact regex Overpass queries and retries transient mirror failures', async () => {
    const query = buildOverpassQuery({
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categories: ['restaurant', 'cafe', 'bakery', 'mall', 'park', 'plaza'],
      limit: 24,
    })
    const nwLines = query
      .split('\n')
      .filter((line) => line.trim().startsWith('nw['))
    assert.equal(nwLines.length, 4)

    let calls = 0
    const retryProvider = new OverpassVenueProvider({
      endpoints: ['https://mirror1.test/api', 'https://mirror2.test/api'],
      maxRetries: 1,
      fetcher: async () => {
        calls += 1
        if (calls === 1) {
          return new Response('busy', { status: 503 })
        }
        return new Response(
          JSON.stringify({
            elements: [
              {
                type: 'node',
                id: 77,
                lat: 19.076,
                lon: 72.8777,
                tags: { name: 'Mirror Cafe', amenity: 'cafe' },
              },
            ],
          }),
          { status: 200 }
        )
      },
    })

    const res = await retryProvider.searchNearby({
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categories: ['cafe'],
      limit: 10,
    })
    assert.equal(calls, 2)
    assert.equal(res.length, 1)
    assert.equal(res[0].name, 'Mirror Cafe')

    // Cache key distinguishes radius and category
    const k1 = buildVenueCacheKey({
      providerId: 'openstreetmap_overpass',
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categoryGroup: 'all',
    })
    const k2 = buildVenueCacheKey({
      providerId: 'openstreetmap_overpass',
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 3000,
      categoryGroup: 'food_beverage',
    })
    assert.notEqual(k1, k2)
  })
})

describe('Venue Normalization & Deduplication', () => {
  it('deduplicates identical IDs and near-duplicate nodes while keeping distinct branches', () => {
    const gm = { latitude: 19.076, longitude: 72.8777 }
    const mm = { latitude: 19.078, longitude: 72.88 }

    const raw: RawProviderVenue[] = [
      {
        providerPlaceId: 'node/1',
        name: 'Blue Tokai',
        category: 'cafe',
        latitude: 19.0761,
        longitude: 72.8778,
        address: null,
        rating: null,
        reviewCount: null,
        priceLevel: null,
        website: null,
        phone: null,
        openingHours: null,
        isOpen: null,
        imageUrl: null,
        sourceAttribution: '© OpenStreetMap contributors',
      },
      // Duplicate providerPlaceId
      {
        providerPlaceId: 'node/1',
        name: 'Blue Tokai',
        category: 'cafe',
        latitude: 19.0761,
        longitude: 72.8778,
        address: null,
        rating: null,
        reviewCount: null,
        priceLevel: null,
        website: null,
        phone: null,
        openingHours: null,
        isOpen: null,
        imageUrl: null,
        sourceAttribution: '© OpenStreetMap contributors',
      },
      // Same name & category within 20m (way duplicate of node/1)
      {
        providerPlaceId: 'way/1',
        name: 'Blue Tokai',
        category: 'cafe',
        latitude: 19.07615,
        longitude: 72.87785,
        address: 'Bandra',
        rating: null,
        reviewCount: null,
        priceLevel: null,
        website: null,
        phone: null,
        openingHours: null,
        isOpen: null,
        imageUrl: null,
        sourceAttribution: '© OpenStreetMap contributors',
      },
      // Distinct branch ~1.2km away -> must NOT be merged!
      {
        providerPlaceId: 'node/2',
        name: 'Blue Tokai',
        category: 'cafe',
        latitude: 19.086,
        longitude: 72.885,
        address: 'Khar',
        rating: null,
        reviewCount: null,
        priceLevel: null,
        website: null,
        phone: null,
        openingHours: null,
        isOpen: null,
        imageUrl: null,
        sourceAttribution: '© OpenStreetMap contributors',
      },
    ]

    const normalized = normalizeAndDeduplicateVenues(raw, gm, mm)
    assert.equal(normalized.length, 2)
    assert.equal(normalized[0].providerPlaceId, 'node/1')
    assert.equal(normalized[1].providerPlaceId, 'node/2')
    assert.ok(normalized[0].distanceFromGeometricMedian >= 0)
    assert.ok(normalized[0].distanceFromMinimax >= 0)
  })
})

describe('Room Venue Discovery Service & Authorization', () => {
  it('enforces authorization, expands radius when empty, handles provider failures, and rejects closed rooms', async () => {
    const hostId = await createTestUser('host')
    const memberId = await createTestUser('mem')
    const outsiderId = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    await joinRoomByPin(memberId, created.pin)

    const sampleVenue: RawProviderVenue = {
      providerPlaceId: 'node/9001',
      name: 'Midpoint Cafe',
      category: 'cafe',
      latitude: 18.8,
      longitude: 73.3,
      address: 'Highway Plaza',
      rating: null,
      reviewCount: null,
      priceLevel: null,
      website: null,
      phone: null,
      openingHours: null,
      isOpen: null,
      imageUrl: null,
      sourceAttribution: '© OpenStreetMap contributors',
    }

    const mockProvider: VenueProvider = {
      id: 'openstreetmap_overpass',
      async searchNearby({ radiusMeters }) {
        return radiusMeters === INITIAL_VENUE_RADIUS_METERS ? [] : [sampleVenue]
      },
    }

    // Insufficient locations -> 400
    const noLocs = await discoverVenuesForRoom(
      created.roomId,
      hostId,
      'all',
      { provider: mockProvider, useCache: false }
    )
    assert.equal(noLocs.ok, false)

    await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 19.076,
      longitude: 72.8777,
      source: 'map_selection',
    })
    await upsertParticipantLocation(created.roomId, memberId, {
      latitude: 18.5204,
      longitude: 73.8567,
      source: 'map_selection',
    })

    // Non-member -> 404
    const outsiderRes = await discoverVenuesForRoom(
      created.roomId,
      outsiderId,
      'all',
      { provider: mockProvider, useCache: false }
    )
    assert.equal(outsiderRes.ok, false)
    if (!outsiderRes.ok) assert.equal(outsiderRes.status, 404)

    // Authorized member -> expands radius to 3000m when 1500m is empty
    const okRes = await discoverVenuesForRoom(
      created.roomId,
      memberId,
      'food_beverage',
      { provider: mockProvider, useCache: false }
    )
    assert.equal(okRes.ok, true)
    if (okRes.ok) {
      assert.equal(okRes.result.radiusUsedMeters, EXPANDED_VENUE_RADIUS_METERS)
      assert.equal(okRes.result.expandedRadius, true)
      assert.equal(okRes.result.venues.length, 1)
      assert.equal(okRes.result.venues[0].name, 'Midpoint Cafe')
    }

    // Provider failure handled safely
    const failingProvider: VenueProvider = {
      id: 'openstreetmap_overpass',
      async searchNearby() {
        throw new VenueProviderError('Rate limited', 429)
      },
    }
    const failRes = await discoverVenuesForRoom(
      created.roomId,
      hostId,
      'all',
      { provider: failingProvider, useCache: false }
    )
    assert.equal(failRes.ok, false)
    if (!failRes.ok) assert.equal(failRes.status, 429)

    // Closed room rejected
    await closeRoomForHost(created.roomId, hostId)
    const closedRes = await discoverVenuesForRoom(
      created.roomId,
      hostId,
      'all',
      { provider: mockProvider, useCache: false }
    )
    assert.equal(closedRes.ok, false)
    if (!closedRes.ok) assert.equal(closedRes.status, 400)
  })
})
