import { isValidGeoPoint } from '@/lib/locations/optimization/geo'
import { mapOsmTagsToCategory } from './categories'
import type {
  RawProviderVenue,
  VenueCategory,
  VenueProvider,
  VenueSearchCenter,
} from './types'

const DEFAULT_OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
]

const OSM_ATTRIBUTION = '© OpenStreetMap contributors'
const PER_ATTEMPT_TIMEOUT_MS = 4500

export type VenueErrorCode =
  | 'rate_limited'
  | 'provider_timeout'
  | 'provider_unavailable'
  | 'invalid_request'
  | 'unexpected_error'

export class VenueProviderError extends Error {
  readonly statusCode: 429 | 502 | 504
  readonly errorCode: VenueErrorCode

  constructor(
    message: string,
    statusCode: 429 | 502 | 504,
    errorCode?: VenueErrorCode
  ) {
    super(message)
    this.name = 'VenueProviderError'
    this.statusCode = statusCode
    this.errorCode =
      errorCode ??
      (statusCode === 429
        ? 'rate_limited'
        : statusCode === 504
          ? 'provider_timeout'
          : 'provider_unavailable')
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

const CATEGORY_OSM_VALUES: Record<
  VenueCategory,
  { key: 'amenity' | 'shop' | 'leisure' | 'place'; values: string[] }
> = {
  restaurant: { key: 'amenity', values: ['restaurant'] },
  cafe: { key: 'amenity', values: ['cafe'] },
  fast_food: { key: 'amenity', values: ['fast_food'] },
  food_court: { key: 'amenity', values: ['food_court'] },
  cinema: { key: 'amenity', values: ['cinema'] },
  community_space: { key: 'amenity', values: ['community_centre', 'arts_centre'] },
  bakery: { key: 'shop', values: ['bakery'] },
  mall: { key: 'shop', values: ['mall', 'department_store'] },
  park: { key: 'leisure', values: ['park', 'garden', 'recreation_ground'] },
  plaza: { key: 'place', values: ['square'] },
}

/**
 * Builds a compact Overpass QL query grouping tag values by key regex
 * (at most 4 nw statements per center instead of 15+ nwr statements).
 */
export function buildOverpassQuery(params: {
  centers: VenueSearchCenter[]
  radiusMeters: number
  categories: VenueCategory[]
  limit: number
}): string {
  const { centers, radiusMeters, categories, limit } = params
  const grouped = new Map<string, string[]>()

  for (const cat of categories) {
    const spec = CATEGORY_OSM_VALUES[cat]
    if (!spec) continue
    const list = grouped.get(spec.key) ?? []
    for (const v of spec.values) {
      if (!list.includes(v)) list.push(v)
    }
    grouped.set(spec.key, list)
  }

  const clauses: string[] = []
  for (const center of centers) {
    const around = `(around:${Math.round(radiusMeters)},${center.latitude.toFixed(6)},${center.longitude.toFixed(6)})`
    for (const [key, values] of grouped.entries()) {
      const expr =
        values.length === 1
          ? `["${key}"="${values[0]}"]`
          : `["${key}"~"^(${values.join('|')})$"]`
      clauses.push(`  nw["name"]${expr}${around};`)
    }
  }

  return `[out:json][timeout:8];\n(\n${clauses.join('\n')}\n);\nout center tags ${Math.max(1, Math.min(limit, 60))};`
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

    const latitude = typeof el.lat === 'number' ? el.lat : el.center?.lat
    const longitude = typeof el.lon === 'number' ? el.lon : el.center?.lon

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

function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null
  const seconds = Number(headerValue)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000
  }
  return null
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))
      },
      { once: true }
    )
  })
}

export interface OverpassProviderOptions {
  fetcher?: typeof fetch
  endpoints?: string[]
  maxRetries?: number
  timeoutMs?: number
}

export class OverpassVenueProvider implements VenueProvider {
  readonly id = 'openstreetmap_overpass' as const
  private readonly fetcher: typeof fetch
  private readonly endpoints: string[]
  private readonly maxRetries: number
  private readonly timeoutMs: number

  constructor(options: OverpassProviderOptions | typeof fetch = {}) {
    if (typeof options === 'function') {
      this.fetcher = options
      this.endpoints = DEFAULT_OVERPASS_ENDPOINTS
      this.maxRetries = 1
      this.timeoutMs = PER_ATTEMPT_TIMEOUT_MS
    } else {
      this.fetcher = options.fetcher ?? fetch
      this.endpoints =
        options.endpoints && options.endpoints.length > 0
          ? options.endpoints
          : DEFAULT_OVERPASS_ENDPOINTS
      this.maxRetries = options.maxRetries ?? 2
      this.timeoutMs = options.timeoutMs ?? PER_ATTEMPT_TIMEOUT_MS
    }
  }

  async searchNearby(params: {
    centers: VenueSearchCenter[]
    radiusMeters: number
    categories: VenueCategory[]
    limit: number
    signal?: AbortSignal
    onAttemptMeta?: (meta: { httpStatus: number | null; retries: number }) => void
  }): Promise<RawProviderVenue[]> {
    const query = buildOverpassQuery(params)
    const maxAttempts = Math.min(this.maxRetries + 1, this.endpoints.length + 1)

    let lastError: VenueProviderError | null = null
    let lastHttpStatus: number | null = null
    let retries = 0

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (params.signal?.aborted) {
        throw new VenueProviderError('Venue search was cancelled.', 502)
      }

      const endpoint = this.endpoints[attempt % this.endpoints.length]
      const timeoutSignal = AbortSignal.timeout(this.timeoutMs)
      const combinedSignal = params.signal
        ? AbortSignal.any([params.signal, timeoutSignal])
        : timeoutSignal

      let res: Response
      try {
        res = await this.fetcher(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            Accept: 'application/json',
            'User-Agent': 'WhereToMeet/1.0 (https://wheretomeet.app)',
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: combinedSignal,
          cache: 'no-store',
        })
        lastHttpStatus = res.status
      } catch (error) {
        if (params.signal?.aborted) {
          throw new VenueProviderError('Venue search was cancelled.', 502)
        }
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        lastError = new VenueProviderError(
          isTimeout
            ? 'Venue provider timed out. Please try again.'
            : 'Unable to reach venue provider.',
          isTimeout ? 504 : 502
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          const backoffMs = Math.min(1200, 250 * Math.pow(2, attempt)) + Math.random() * 150
          await sleep(backoffMs, params.signal)
          continue
        }
        break
      }

      if (res.status === 429) {
        const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'))
        lastError = new VenueProviderError(
          'Venue search is temporarily rate-limited. Please wait a moment.',
          429
        )
        if (attempt < maxAttempts - 1 && (retryAfterMs === null || retryAfterMs <= 1500)) {
          retries += 1
          await sleep(retryAfterMs ?? 300, params.signal)
          continue
        }
        // Try next mirror if available without long sleep
        if (attempt < maxAttempts - 1 && this.endpoints.length > 1) {
          retries += 1
          continue
        }
        break
      }

      if (res.status === 502 || res.status === 503 || res.status === 504) {
        lastError = new VenueProviderError(
          res.status === 504
            ? 'Venue provider timed out. Please try again.'
            : 'Venue provider is temporarily unavailable.',
          res.status === 504 ? 504 : 502
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          const backoffMs = Math.min(1000, 200 * Math.pow(2, attempt)) + Math.random() * 100
          await sleep(backoffMs, params.signal)
          continue
        }
        break
      }

      if (!res.ok) {
        lastError = new VenueProviderError(
          'Venue provider returned an error.',
          502
        )
        break
      }

      const text = await res.text()
      if (!text.trim().startsWith('{')) {
        lastError = new VenueProviderError(
          'Venue provider returned an unexpected non-JSON response.',
          502
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          continue
        }
        break
      }

      let json: OverpassResponse
      try {
        json = JSON.parse(text) as OverpassResponse
      } catch {
        lastError = new VenueProviderError(
          'Venue provider returned an invalid JSON response.',
          502
        )
        break
      }

      if (!Array.isArray(json.elements)) {
        lastError = new VenueProviderError(
          'Venue provider returned an unexpected payload.',
          502
        )
        break
      }

      params.onAttemptMeta?.({ httpStatus: lastHttpStatus, retries })
      return parseOverpassElements(json.elements, new Set(params.categories))
    }

    params.onAttemptMeta?.({ httpStatus: lastHttpStatus, retries })
    throw (
      lastError ??
      new VenueProviderError('Unable to reach venue provider.', 502)
    )
  }
}
