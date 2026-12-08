import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { upsertParticipantLocation } from '@/lib/locations/service'
import { mapGeoapifyCategoriesToVenueCategory } from '@/lib/locations/venues/categories'
import {
  buildGeoapifyPlacesUrl,
  GeoapifyVenueProvider,
  parseGeoapifyFeatureCollection,
} from '@/lib/locations/venues/geoapify-provider'
import { VenueProviderError } from '@/lib/locations/venues/overpass-provider'
import {
  buildVenueCacheKey,
  discoverVenuesForRoom,
} from '@/lib/locations/venues/service'
import type { VenueCategory } from '@/lib/locations/venues/types'
import { createRoomForUser, joinRoomByPin } from '@/lib/rooms/service'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Geo ${tag}`,
    username: `g_${tag}_${suffix}`.slice(0, 20),
    email: `geo-${suffix}@example.com`,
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

describe('Geoapify Places API Provider (Mocked)', () => {
  it('builds spatial URLs with longitude,latitude order and sends x-api-key header', async () => {
    const builtUrl = buildGeoapifyPlacesUrl({
      center: { latitude: 19.076, longitude: 72.8777 },
      radiusMeters: 1500,
      categories: ['cafe', 'restaurant'],
      limit: 20,
    })
    assert.ok(builtUrl.includes('filter=circle%3A72.877700%2C19.076000%2C1500'))
    assert.ok(builtUrl.includes('bias=proximity%3A72.877700%2C19.076000'))
    assert.ok(!builtUrl.includes('apiKey='))

    let seenHeaderKey: string | null = null
    let seenUrl = ''
    const provider = new GeoapifyVenueProvider({
      apiKey: 'test-key-123',
      fetcher: async (input, init) => {
        seenUrl = String(input)
        seenHeaderKey = new Headers(init?.headers).get('x-api-key')
        return new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [72.8778, 19.0761] },
                properties: {
                  place_id: 'gp_1',
                  name: 'Bombay Canteen',
                  formatted: 'Lower Parel, Mumbai',
                  categories: ['catering', 'catering.restaurant'],
                  opening_hours: '12:00-23:30',
                  website: 'https://example.com',
                },
              },
            ],
          }),
          { status: 200 }
        )
      },
    })

    const res = await provider.searchNearby({
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categories: ['restaurant'],
      limit: 20,
    })

    assert.equal(seenHeaderKey, 'test-key-123')
    assert.ok(!seenUrl.includes('test-key-123'))
    assert.equal(res.length, 1)
    assert.equal(res[0].providerPlaceId, 'gp_1')
    assert.equal(res[0].latitude, 19.0761)
    assert.equal(res[0].longitude, 72.8778)
    assert.equal(res[0].rating, null)
  })

  it('normalizes GeoJSON features, maps categories, and skips malformed items', () => {
    assert.equal(
      mapGeoapifyCategoriesToVenueCategory(['commercial.food_and_drink.bakery']),
      'bakery'
    )
    assert.equal(
      mapGeoapifyCategoriesToVenueCategory(['entertainment.cinema']),
      'cinema'
    )
    assert.equal(mapGeoapifyCategoriesToVenueCategory(['unknown.cat']), null)

    const allowed = new Set<VenueCategory>(['cafe', 'park'])
    const parsed = parseGeoapifyFeatureCollection(
      {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [72.87, 19.07] },
            properties: {
              place_id: 'gp_ok',
              name: 'Green Park',
              categories: ['leisure.park'],
            },
          },
          // Missing name -> skipped
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [72.87, 19.07] },
            properties: { place_id: 'gp_noname', categories: ['leisure.park'] },
          },
          // Invalid latitude -> skipped
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [72.87, 120] },
            properties: {
              place_id: 'gp_badlat',
              name: 'Bad Lat',
              categories: ['leisure.park'],
            },
          },
          // Unsupported category -> skipped
          {
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [72.87, 19.07] },
            properties: {
              place_id: 'gp_atm',
              name: 'ATM',
              categories: ['service.financial.atm'],
            },
          },
        ],
      },
      allowed
    )

    assert.equal(parsed.length, 1)
    assert.equal(parsed[0].providerPlaceId, 'gp_ok')
    assert.equal(parsed[0].address, null)

    assert.throws(
      () => parseGeoapifyFeatureCollection({ type: 'Invalid' }, allowed),
      (err: unknown) => err instanceof VenueProviderError && err.statusCode === 502
    )
  })

  it('handles missing API key, 401/403, 429, 5xx retries, timeout, network error, and malformed JSON', async () => {
    const missingKeyProvider = new GeoapifyVenueProvider({ apiKey: '' })
    await assert.rejects(
      missingKeyProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError &&
        err.errorCode === 'provider_unavailable'
    )

    // 401 must NOT retry
    let authCalls = 0
    const authFailProvider = new GeoapifyVenueProvider({
      apiKey: 'bad',
      maxRetries: 2,
      fetcher: async () => {
        authCalls += 1
        return new Response('unauthorized', { status: 401 })
      },
    })
    await assert.rejects(
      authFailProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError &&
        err.errorCode === 'provider_unavailable'
    )
    assert.equal(authCalls, 1)

    // 429 retries then throws rate_limited
    let rateCalls = 0
    const rateProvider = new GeoapifyVenueProvider({
      apiKey: 'k',
      maxRetries: 1,
      fetcher: async () => {
        rateCalls += 1
        return new Response('limit', { status: 429 })
      },
    })
    await assert.rejects(
      rateProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError &&
        err.statusCode === 429 &&
        err.errorCode === 'rate_limited'
    )
    assert.equal(rateCalls, 2)

    // 5xx recovers on retry
    let fiveCalls = 0
    const retry5xxProvider = new GeoapifyVenueProvider({
      apiKey: 'k',
      maxRetries: 1,
      fetcher: async () => {
        fiveCalls += 1
        if (fiveCalls === 1) return new Response('err', { status: 503 })
        return new Response(
          JSON.stringify({ type: 'FeatureCollection', features: [] }),
          { status: 200 }
        )
      },
    })
    const ok = await retry5xxProvider.searchNearby({
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categories: ['cafe'],
      limit: 10,
    })
    assert.equal(fiveCalls, 2)
    assert.deepEqual(ok, [])

    // Timeout
    const timeoutProvider = new GeoapifyVenueProvider({
      apiKey: 'k',
      maxRetries: 0,
      fetcher: async () => {
        const e = new Error('timeout')
        e.name = 'TimeoutError'
        throw e
      },
    })
    await assert.rejects(
      timeoutProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) =>
        err instanceof VenueProviderError &&
        err.statusCode === 504 &&
        err.errorCode === 'provider_timeout'
    )

    // Malformed JSON
    const badJsonProvider = new GeoapifyVenueProvider({
      apiKey: 'k',
      maxRetries: 0,
      fetcher: async () => new Response('not-json', { status: 200 }),
    })
    await assert.rejects(
      badJsonProvider.searchNearby({
        centers: [{ latitude: 19.076, longitude: 72.8777 }],
        radiusMeters: 1500,
        categories: ['cafe'],
        limit: 10,
      }),
      (err: unknown) => err instanceof VenueProviderError && err.statusCode === 502
    )
  })

  it('uses provider-aware v3 cache keys and integrates with discoverVenuesForRoom', async () => {
    const kGeo = buildVenueCacheKey({
      providerId: 'geoapify_places',
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categoryGroup: 'all',
    })
    const kOver = buildVenueCacheKey({
      providerId: 'openstreetmap_overpass',
      centers: [{ latitude: 19.076, longitude: 72.8777 }],
      radiusMeters: 1500,
      categoryGroup: 'all',
    })
    assert.notEqual(kGeo, kOver)
    assert.ok(kGeo.startsWith('venues:v3:geoapify_places:'))

    const hostId = await createTestUser('host')
    const memberId = await createTestUser('mem')
    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)
    await joinRoomByPin(memberId, created.pin)

    await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 19.076,
      longitude: 72.8777,
      source: 'map_selection',
    })
    await upsertParticipantLocation(created.roomId, memberId, {
      latitude: 19.082,
      longitude: 72.885,
      source: 'map_selection',
    })

    const mockGeoapify = new GeoapifyVenueProvider({
      apiKey: 'test-key',
      fetcher: async () =>
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: { type: 'Point', coordinates: [72.881, 19.079] },
                properties: {
                  place_id: 'gp_room_1',
                  name: 'Kala Ghoda Cafe',
                  formatted: 'Fort, Mumbai',
                  categories: ['catering.cafe'],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    })

    const res = await discoverVenuesForRoom(created.roomId, hostId, 'all', {
      provider: mockGeoapify,
      useCache: false,
    })
    assert.equal(res.ok, true)
    if (res.ok) {
      assert.equal(res.result.venues.length, 1)
      assert.equal(res.result.venues[0].provider, 'geoapify_places')
      assert.ok(res.result.attribution.includes('Powered by Geoapify'))
    }
  })
})
