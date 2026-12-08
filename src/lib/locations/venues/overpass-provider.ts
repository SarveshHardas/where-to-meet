import { isValidGeoPoint } from '@/lib/locations/optimization/geo'
import { mapOsmTagsToCategory } from './categories'
import type {
  RawProviderVenue,
  VenueCategory,
  VenueProvider,
  VenueSearchCenter,
} from './types'

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter'
const OSM_ATTRIBUTION = '© OpenStreetMap contributors'

export class VenueProviderError extends Error {
  readonly statusCode: 429 | 502 | 504

  constructor(message: string, statusCode: 429 | 502 | 504) {
    super(message)
    this.name = 'VenueProviderError'
    this.statusCode = statusCode
  }
}

interface OverpassElement {
  type?: string
  id?: number | string
  lat?: number
  lon?: number
  center?: { lat?: number; lon?: number }
  tags?: Record<string, string | undefined>
}

interface OverpassResponse {
  elements?: unknown[]
}

const CATEGORY_TO_OSM_FILTERS: Record<VenueCategory, string[]> = {
  restaurant: ['["amenity"="restaurant"]["name"]'],
  cafe: ['["amenity"="cafe"]["name"]'],
  fast_food: ['["amenity"="fast_food"]["name"]'],
  food_court: ['["amenity"="food_court"]["name"]'],
  bakery: ['["shop"="bakery"]["name"]', '["amenity"="bakery"]["name"]'],
  mall: ['["shop"="mall"]["name"]', '["shop"="department_store"]["name"]'],
  cinema: ['["amenity"="cinema"]["name"]'],
  park: [
    '["leisure"="park"]["name"]',
    '["leisure"="garden"]["name"]',
    '["leisure"="recreation_ground"]["name"]',
  ],
  plaza: ['["place"="square"]["name"]'],
  community_space: [
    '["amenity"="community_centre"]["name"]',
    '["amenity"="arts_centre"]["name"]',
  ],
}

export function buildOverpassQuery(params: {
  centers: VenueSearchCenter[]
  radiusMeters: number
  categories: VenueCategory[]
  limit: number
}): string {
  const { centers, radiusMeters, categories, limit } = params
  const clauses: string[] = []

  for (const center of centers) {
    const around = `(around:${Math.round(radiusMeters)},${center.latitude.toFixed(6)},${center.longitude.toFixed(6)})`
    for (const cat of categories) {
      for (const filter of CATEGORY_TO_OSM_FILTERS[cat]) {
        clauses.push(`  nwr${filter}${around};`)
      }
    }
  }

  return `[out:json][timeout:10];\n(\n${clauses.join('\n')}\n);\nout center tags ${Math.max(1, Math.min(limit, 80))};`
}

function formatOsmAddress(
  tags: Record<string, string | undefined>
): string | null {
  if (tags['addr:full']?.trim()) {
    return tags['addr:full'].trim()
  }

  const streetLine = [tags['addr:housenumber'], tags['addr:street']]
    .filter((v): v is string => Boolean(v?.trim()))
    .join(' ')
    .trim()

  const parts = [
    streetLine,
    tags['addr:suburb']?.trim(),
    tags['addr:city']?.trim() || tags['addr:town']?.trim(),
    tags['addr:postcode']?.trim(),
  ].filter((v): v is string => Boolean(v && v.length > 0))

  return parts.length > 0 ? parts.join(', ') : null
}

export function parseOverpassElements(
  elements: unknown[],
  allowedCategories: Set<VenueCategory>
): RawProviderVenue[] {
  const results: RawProviderVenue[] = []

  for (const raw of elements) {
    if (!raw || typeof raw !== 'object') continue
    const el = raw as OverpassElement
    const tags = el.tags
    if (!tags || typeof tags !== 'object') continue

    const name = tags.name?.trim()
    if (!name) continue

    const category = mapOsmTagsToCategory(tags)
    if (!category || !allowedCategories.has(category)) continue

    const latitude =
      typeof el.lat === 'number' ? el.lat : el.center?.lat
    const longitude =
      typeof el.lon === 'number' ? el.lon : el.center?.lon

    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !isValidGeoPoint({ latitude, longitude })
    ) {
      continue
    }

    const providerPlaceId =
      el.type && el.id !== undefined ? `${el.type}/${el.id}` : ''
    if (!providerPlaceId) continue

    results.push({
      providerPlaceId,
      name,
      category,
      latitude,
      longitude,
      address: formatOsmAddress(tags),
      rating: null,
      reviewCount: null,
      priceLevel: null,
      website: tags.website?.trim() || tags['contact:website']?.trim() || null,
      phone: tags.phone?.trim() || tags['contact:phone']?.trim() || null,
      openingHours: tags.opening_hours?.trim() || null,
      isOpen: null,
      imageUrl: null,
      sourceAttribution: OSM_ATTRIBUTION,
    })
  }

  return results
}

export class OverpassVenueProvider implements VenueProvider {
  readonly id = 'openstreetmap_overpass' as const
  private readonly fetcher: typeof fetch

  constructor(fetcher: typeof fetch = fetch) {
    this.fetcher = fetcher
  }

  async searchNearby(params: {
    centers: VenueSearchCenter[]
    radiusMeters: number
    categories: VenueCategory[]
    limit: number
  }): Promise<RawProviderVenue[]> {
    const query = buildOverpassQuery(params)

    let res: Response
    try {
      res = await this.fetcher(OVERPASS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'WhereToMeet/1.0 (https://wheretomeet.app)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(11_000),
        cache: 'no-store',
      })
    } catch (error) {
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw new VenueProviderError(
        isTimeout
          ? 'Venue provider timed out. Please try again.'
          : 'Unable to reach venue provider.',
        isTimeout ? 504 : 502
      )
    }

    if (res.status === 429) {
      throw new VenueProviderError(
        'Venue search is temporarily rate-limited. Please wait a moment.',
        429
      )
    }

    if (res.status === 504) {
      throw new VenueProviderError(
        'Venue provider timed out. Please try again.',
        504
      )
    }

    if (!res.ok) {
      throw new VenueProviderError(
        'Venue provider returned an error.',
        502
      )
    }

    let json: OverpassResponse
    try {
      json = (await res.json()) as OverpassResponse
    } catch {
      throw new VenueProviderError(
        'Venue provider returned an invalid response.',
        502
      )
    }

    if (!Array.isArray(json.elements)) {
      throw new VenueProviderError(
        'Venue provider returned an unexpected payload.',
        502
      )
    }

    return parseOverpassElements(json.elements, new Set(params.categories))
  }
}
