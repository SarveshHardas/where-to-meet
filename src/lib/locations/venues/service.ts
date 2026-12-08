import { z } from 'zod'
import { greatCircleDistanceMeters, isValidGeoPoint } from '@/lib/locations/optimization/geo'
import { calculateRoomOptimization } from '@/lib/locations/optimization/service'
import type { GeoPoint } from '@/lib/locations/optimization/types'
import { getRedis } from '@/lib/redis'
import { VENUE_CATEGORY_GROUPS } from './categories'
import { OverpassVenueProvider, VenueProviderError } from './overpass-provider'
import type {
  NormalizedVenue,
  RawProviderVenue,
  RoomVenuesResult,
  VenueCategoryGroup,
  VenueProvider,
  VenueSearchCenter,
} from './types'

export const INITIAL_VENUE_RADIUS_METERS = 1500
export const EXPANDED_VENUE_RADIUS_METERS = 3000
export const MAX_VENUE_RESULTS = 24
const VENUE_CACHE_TTL_SEC = 600 // 10 minutes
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

function normalizeNameForDedup(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function normalizeAndDeduplicateVenues(
  rawVenues: RawProviderVenue[],
  gmPoint: GeoPoint,
  mmPoint: GeoPoint,
  providerId: 'openstreetmap_overpass' = 'openstreetmap_overpass',
  limit: number = MAX_VENUE_RESULTS
): NormalizedVenue[] {
  const seenIds = new Set<string>()
  const accepted: NormalizedVenue[] = []

  for (const raw of rawVenues) {
    const name = raw.name?.trim()
    if (!name) continue
    if (!isValidGeoPoint({ latitude: raw.latitude, longitude: raw.longitude })) {
      continue
    }

    if (raw.providerPlaceId) {
      if (seenIds.has(raw.providerPlaceId)) continue
      seenIds.add(raw.providerPlaceId)
    }

    // Conservative secondary dedup for same OSM feature mapped as node + way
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
  return accepted.slice(0, limit)
}

function buildVenueCacheKey(params: {
  providerId: string
  centers: VenueSearchCenter[]
  radiusMeters: number
  categoryGroup: VenueCategoryGroup
}): string {
  const centerPart = params.centers
    .map((c) => `${c.latitude.toFixed(3)},${c.longitude.toFixed(3)}`)
    .sort()
    .join('|')
  return `venues:${params.providerId}:${centerPart}:r${params.radiusMeters}:${params.categoryGroup}`
}

async function searchWithOptionalCache(params: {
  provider: VenueProvider
  centers: VenueSearchCenter[]
  radiusMeters: number
  categoryGroup: VenueCategoryGroup
  useCache: boolean
}): Promise<RawProviderVenue[]> {
  const categories = VENUE_CATEGORY_GROUPS[params.categoryGroup].categories
  const cacheKey = buildVenueCacheKey({
    providerId: params.provider.id,
    centers: params.centers,
    radiusMeters: params.radiusMeters,
    categoryGroup: params.categoryGroup,
  })

  if (params.useCache) {
    try {
      const cached = await getRedis().get<RawProviderVenue[]>(cacheKey)
      if (Array.isArray(cached)) {
        return cached
      }
    } catch {
      // Cache miss / Redis unavailable -> fall through to provider
    }
  }

  const raw = await params.provider.searchNearby({
    centers: params.centers,
    radiusMeters: params.radiusMeters,
    categories,
    limit: MAX_VENUE_RESULTS * 2,
  })

  if (params.useCache && raw.length > 0) {
    try {
      await getRedis().set(cacheKey, raw, { ex: VENUE_CACHE_TTL_SEC })
    } catch {
      // Non-fatal cache write failure
    }
  }

  return raw
}

export async function discoverVenuesForRoom(
  rawRoomId: string,
  userId: string,
  rawCategoryGroup: unknown = 'all',
  options?: { provider?: VenueProvider; useCache?: boolean }
): Promise<
  | { ok: true; result: RoomVenuesResult }
  | { ok: false; error: string; status: 400 | 404 | 429 | 502 | 504 }
> {
  const parsedGroup = venueCategoryGroupSchema.safeParse(rawCategoryGroup)
  if (!parsedGroup.success) {
    return { ok: false, error: 'Invalid venue category filter.', status: 400 }
  }

  const optOutcome = await calculateRoomOptimization(rawRoomId, userId)
  if (!optOutcome.ok) {
    return {
      ok: false,
      error: optOutcome.error,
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

  const provider = options?.provider ?? new OverpassVenueProvider()
  const useCache = options?.useCache ?? true
  const categoryGroup = parsedGroup.data

  try {
    let radiusUsed = INITIAL_VENUE_RADIUS_METERS
    let expandedRadius = false

    let raw = await searchWithOptionalCache({
      provider,
      centers,
      radiusMeters: radiusUsed,
      categoryGroup,
      useCache,
    })

    let venues = normalizeAndDeduplicateVenues(
      raw,
      gmPoint,
      mmPoint,
      provider.id
    )

    if (venues.length === 0) {
      radiusUsed = EXPANDED_VENUE_RADIUS_METERS
      expandedRadius = true
      raw = await searchWithOptionalCache({
        provider,
        centers,
        radiusMeters: radiusUsed,
        categoryGroup,
        useCache,
      })
      venues = normalizeAndDeduplicateVenues(
        raw,
        gmPoint,
        mmPoint,
        provider.id
      )
    }

    return {
      ok: true,
      result: {
        roomId: opt.roomId,
        radiusUsedMeters: radiusUsed,
        expandedRadius,
        categoryFilter: categoryGroup,
        attribution: '© OpenStreetMap contributors',
        venues,
        calculatedAt: new Date().toISOString(),
      },
    }
  } catch (error) {
    if (error instanceof VenueProviderError) {
      return {
        ok: false,
        error: error.message,
        status: error.statusCode,
      }
    }
    return {
      ok: false,
      error: 'Unable to discover nearby venues right now.',
      status: 502,
    }
  }
}
