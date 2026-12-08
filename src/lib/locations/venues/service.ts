import crypto from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/lib/db'
import { roomStates } from '@/lib/db/schema'
import {
  greatCircleDistanceMeters,
  isValidGeoPoint,
} from '@/lib/locations/optimization/geo'
import { calculateRoomOptimization } from '@/lib/locations/optimization/service'
import type { GeoPoint } from '@/lib/locations/optimization/types'
import { getRedis } from '@/lib/redis'
import { ensureRoomStateRow } from '@/lib/rooms/state'
import { VENUE_CATEGORY_GROUPS } from './categories'
import { GeoapifyVenueProvider } from './geoapify-provider'
import { VenueProviderError, type VenueErrorCode } from './overpass-provider'
import type {
  NormalizedVenue,
  RawProviderVenue,
  RoomVenuesResult,
  VenueCategoryGroup,
  VenueProvider,
  VenueProviderId,
  VenueSearchCenter,
} from './types'

export const INITIAL_VENUE_RADIUS_METERS = 1500
export const EXPANDED_VENUE_RADIUS_METERS = 3000
export const MAX_VENUE_RESULTS = 30
const VENUE_FRESH_TTL_MS = 10 * 60 * 1000 // 10 minutes
const VENUE_STALE_TTL_SEC = 60 * 60 // 1 hour fallback retention
const DUPLICATE_PROXIMITY_METERS = 60

export const venueCategoryGroupSchema = z
  .enum([
    'all',
    'food_beverage',
    'shopping_entertainment',
    'outdoor_recreation',
    'meeting_places',
  ])
  .default('all')

interface CachedVenueEntry {
  venues: RawProviderVenue[]
  cachedAt: number
}

function normalizeNameForDedup(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeAndDeduplicateWithStats(
  rawVenues: RawProviderVenue[],
  gmPoint: GeoPoint,
  mmPoint: GeoPoint,
  providerId: VenueProviderId = 'geoapify_places',
  limit: number = MAX_VENUE_RESULTS
): { venues: NormalizedVenue[]; normalizedCount: number } {
  const seenIds = new Set<string>()
  const accepted: NormalizedVenue[] = []
  let normalizedCount = 0

  for (const raw of rawVenues) {
    const name = raw.name?.trim()
    if (!name) continue
    if (!isValidGeoPoint({ latitude: raw.latitude, longitude: raw.longitude })) {
      continue
    }
    normalizedCount += 1

    if (raw.providerPlaceId) {
      if (seenIds.has(raw.providerPlaceId)) continue
      seenIds.add(raw.providerPlaceId)
    }

    const normName = normalizeNameForDedup(name)
    const isNearDuplicate = accepted.some((existing) => {
      if (existing.category !== raw.category) return false
      if (normalizeNameForDedup(existing.name) !== normName) return false
      const dist = greatCircleDistanceMeters(
        { latitude: existing.latitude, longitude: existing.longitude },
        { latitude: raw.latitude, longitude: raw.longitude }
      )
      return dist < DUPLICATE_PROXIMITY_METERS
    })
    if (isNearDuplicate) continue

    const pt: GeoPoint = { latitude: raw.latitude, longitude: raw.longitude }
    accepted.push({
      provider: providerId,
      providerPlaceId: raw.providerPlaceId,
      name,
      category: raw.category,
      latitude: raw.latitude,
      longitude: raw.longitude,
      address: raw.address,
      distanceFromGeometricMedian: Math.round(
        greatCircleDistanceMeters(pt, gmPoint)
      ),
      distanceFromMinimax: Math.round(greatCircleDistanceMeters(pt, mmPoint)),
      rating: raw.rating,
      reviewCount: raw.reviewCount,
      priceLevel: raw.priceLevel,
      website: raw.website,
      phone: raw.phone,
      openingHours: raw.openingHours,
      isOpen: raw.isOpen,
      imageUrl: raw.imageUrl,
      sourceAttribution: raw.sourceAttribution,
    })
  }

  accepted.sort(
    (a, b) => a.distanceFromGeometricMedian - b.distanceFromGeometricMedian
  )
  return {
    venues: accepted.slice(0, limit),
    normalizedCount,
  }
}

export function normalizeAndDeduplicateVenues(
  rawVenues: RawProviderVenue[],
  gmPoint: GeoPoint,
  mmPoint: GeoPoint,
  providerId: VenueProviderId = 'geoapify_places',
  limit: number = MAX_VENUE_RESULTS
): NormalizedVenue[] {
  return normalizeAndDeduplicateWithStats(
    rawVenues,
    gmPoint,
    mmPoint,
    providerId,
    limit
  ).venues
}

export function buildVenueCacheKey(params: {
  providerId: string
  centers: VenueSearchCenter[]
  radiusMeters: number
  categoryGroup: VenueCategoryGroup
}): string {
  const centerPart = params.centers
    .map((c) => `${c.latitude.toFixed(3)},${c.longitude.toFixed(3)}`)
    .sort()
    .join('|')
  return `venues:v3:${params.providerId}:${centerPart}:r${Math.round(params.radiusMeters)}:${params.categoryGroup}`
}

async function searchWithCache(params: {
  provider: VenueProvider
  centers: VenueSearchCenter[]
  radiusMeters: number
  categoryGroup: VenueCategoryGroup
  useCache: boolean
  signal?: AbortSignal
}): Promise<{
  raw: RawProviderVenue[]
  cacheHit: boolean
  stale: boolean
  httpStatus: number | null
  retries: number
}> {
  const categories = VENUE_CATEGORY_GROUPS[params.categoryGroup].categories
  const cacheKey = buildVenueCacheKey({
    providerId: params.provider.id,
    centers: params.centers,
    radiusMeters: params.radiusMeters,
    categoryGroup: params.categoryGroup,
  })

  let staleFallback: CachedVenueEntry | null = null

  if (params.useCache) {
    try {
      const cached = await getRedis().get<CachedVenueEntry>(cacheKey)
      if (cached && Array.isArray(cached.venues) && typeof cached.cachedAt === 'number') {
        const ageMs = Date.now() - cached.cachedAt
        if (ageMs <= VENUE_FRESH_TTL_MS) {
          return {
            raw: cached.venues,
            cacheHit: true,
            stale: false,
            httpStatus: null,
            retries: 0,
          }
        }
        staleFallback = cached
      }
    } catch {
      // Redis unavailable -> fall through to live provider
    }
  }

  let httpStatus: number | null = null
  let retries = 0

  try {
    const raw = await params.provider.searchNearby({
      centers: params.centers,
      radiusMeters: params.radiusMeters,
      categories,
      limit: MAX_VENUE_RESULTS * 2,
      signal: params.signal,
      onAttemptMeta: (meta) => {
        httpStatus = meta.httpStatus
        retries = meta.retries
      },
    })

    if (params.useCache && raw.length > 0) {
      try {
        const entry: CachedVenueEntry = { venues: raw, cachedAt: Date.now() }
        await getRedis().set(cacheKey, entry, { ex: VENUE_STALE_TTL_SEC })
      } catch {
        // Non-fatal cache write failure
      }
    }

    return {
      raw,
      cacheHit: false,
      stale: false,
      httpStatus,
      retries,
    }
  } catch (error) {
    // Preserve stale cached venues on transient provider failure
    if (staleFallback && staleFallback.venues.length > 0) {
      return {
        raw: staleFallback.venues,
        cacheHit: true,
        stale: true,
        httpStatus,
        retries,
      }
    }
    throw error
  }
}

export async function discoverVenuesForRoom(
  rawRoomId: string,
  userId: string,
  rawCategoryGroup: unknown = 'all',
  options?: {
    provider?: VenueProvider
    useCache?: boolean
    signal?: AbortSignal
    requestId?: string
  }
): Promise<
  | { ok: true; result: RoomVenuesResult }
  | {
    ok: false
    error: string
    errorCode: VenueErrorCode
    status: 400 | 404 | 429 | 502 | 504
  }
> {
  const startedAt = Date.now()
  const requestId = options?.requestId ?? crypto.randomUUID()

  const parsedGroup = venueCategoryGroupSchema.safeParse(rawCategoryGroup)
  if (!parsedGroup.success) {
    return {
      ok: false,
      error: 'Invalid venue category filter.',
      errorCode: 'invalid_request',
      status: 400,
    }
  }

  const optOutcome = await calculateRoomOptimization(rawRoomId, userId)
  if (!optOutcome.ok) {
    return {
      ok: false,
      error: optOutcome.error,
      errorCode: 'invalid_request',
      status: optOutcome.status,
    }
  }

  const opt = optOutcome.result
  const gmPoint: GeoPoint = {
    latitude: opt.geometricMedian.latitude,
    longitude: opt.geometricMedian.longitude,
  }
  const mmPoint: GeoPoint = {
    latitude: opt.minimax.latitude,
    longitude: opt.minimax.longitude,
  }

  const separation = greatCircleDistanceMeters(gmPoint, mmPoint)
  const centers: VenueSearchCenter[] =
    separation < 250 ? [gmPoint] : [gmPoint, mmPoint]

  const provider = options?.provider ?? new GeoapifyVenueProvider()
  const useCache = options?.useCache ?? true
  const categoryGroup = parsedGroup.data
  const categories = VENUE_CATEGORY_GROUPS[categoryGroup].categories

  const db = getDb()
  await ensureRoomStateRow(db, opt.roomId)
  const [stateRow] = await db
    .select({
      locationRevision: roomStates.locationRevision,
      venueCategory: roomStates.venueCategory,
      venuesRevision: roomStates.venuesRevision,
      venuesResult: roomStates.venuesResult,
    })
    .from(roomStates)
    .where(eq(roomStates.roomId, opt.roomId))
    .limit(1)

  const snapshotLocationRevision = stateRow?.locationRevision ?? 0

  if (
    useCache &&
    stateRow?.venuesResult &&
    stateRow.venuesRevision === snapshotLocationRevision &&
    stateRow.venueCategory === categoryGroup
  ) {
    return {
      ok: true,
      result: stateRow.venuesResult as RoomVenuesResult,
    }
  }

  let radiusUsed = INITIAL_VENUE_RADIUS_METERS
  let expandedRadius = false

  try {
    let fetchOutcome = await searchWithCache({
      provider,
      centers,
      radiusMeters: radiusUsed,
      categoryGroup,
      useCache,
      signal: options?.signal,
    })

    let dedup = normalizeAndDeduplicateWithStats(
      fetchOutcome.raw,
      gmPoint,
      mmPoint,
      provider.id
    )

    if (dedup.venues.length === 0) {
      radiusUsed = EXPANDED_VENUE_RADIUS_METERS
      expandedRadius = true
      fetchOutcome = await searchWithCache({
        provider,
        centers,
        radiusMeters: radiusUsed,
        categoryGroup,
        useCache,
        signal: options?.signal,
      })
      dedup = normalizeAndDeduplicateWithStats(
        fetchOutcome.raw,
        gmPoint,
        mmPoint,
        provider.id
      )
    }

    console.info(
      JSON.stringify({
        event: 'venue_discovery',
        requestId,
        provider: provider.id,
        centerCount: centers.length,
        radiusMeters: radiusUsed,
        categories,
        cacheHit: fetchOutcome.cacheHit,
        stale: fetchOutcome.stale,
        httpStatus: fetchOutcome.httpStatus,
        durationMs: Date.now() - startedAt,
        retries: fetchOutcome.retries,
        errorCategory: null,
        rawCount: fetchOutcome.raw.length,
        normalizedCount: dedup.normalizedCount,
        deduplicatedCount: dedup.venues.length,
        creditsEstimated:
          fetchOutcome.cacheHit
            ? 0
            : Math.ceil(fetchOutcome.raw.length / 20),
      })
    )

    const venueResult: RoomVenuesResult = {
      roomId: opt.roomId,
      radiusUsedMeters: radiusUsed,
      expandedRadius,
      categoryFilter: categoryGroup,
      attribution:
        provider.id === 'geoapify_places'
          ? 'Powered by Geoapify · © OpenStreetMap contributors'
          : '© OpenStreetMap contributors',
      cached: fetchOutcome.cacheHit,
      stale: fetchOutcome.stale,
      venues: dedup.venues,
      calculatedAt: new Date().toISOString(),
    }

    // Persist at the room level only if locations did not change while fetching.
    await db
      .update(roomStates)
      .set({
        venueCategory: categoryGroup,
        venuesRevision: snapshotLocationRevision,
        venuesResult: venueResult,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(roomStates.roomId, opt.roomId),
          eq(roomStates.locationRevision, snapshotLocationRevision)
        )
      )

    return {
      ok: true,
      result: venueResult,
    }
  } catch (error) {
    const providerErr =
      error instanceof VenueProviderError
        ? error
        : new VenueProviderError(
          'Unable to discover nearby venues right now.',
          502,
          'unexpected_error'
        )

    console.error(
      JSON.stringify({
        event: 'venue_discovery_error',
        requestId,
        provider: provider.id,
        centerCount: centers.length,
        radiusMeters: radiusUsed,
        categories,
        cacheHit: false,
        httpStatus: providerErr.statusCode,
        durationMs: Date.now() - startedAt,
        errorCategory: providerErr.errorCode,
      })
    )

    return {
      ok: false,
      error: providerErr.message,
      errorCode: providerErr.errorCode,
      status: providerErr.statusCode,
    }
  }
}
