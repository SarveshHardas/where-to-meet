import { getGeoapifyEnv } from '@/lib/env'
import { isValidGeoPoint } from '@/lib/locations/optimization/geo'
import {
  GEOAPIFY_CATEGORY_MAP,
  mapGeoapifyCategoriesToVenueCategory,
} from './categories'
import { VenueProviderError } from './overpass-provider'
import type {
  RawProviderVenue,
  VenueCategory,
  VenueProvider,
  VenueSearchCenter,
} from './types'

const GEOAPIFY_ENDPOINT = 'https://api.geoapify.com/v2/places'
const GEOAPIFY_ATTRIBUTION = 'Powered by Geoapify · © OpenStreetMap contributors'
const PER_REQUEST_TIMEOUT_MS = 6000
const DEFAULT_LIMIT_PER_CENTER = 20

interface GeoapifyFeature {
  type?: string
  geometry?: {
    type?: string
    coordinates?: unknown[]
  }
  properties?: {
    place_id?: string
    name?: string
    formatted?: string
    address_line1?: string
    address_line2?: string
    lon?: number
    lat?: number
    categories?: string[]
    website?: string
    opening_hours?: string
    contact?: {
      phone?: string
      website?: string
    }
  }
}

interface GeoapifyFeatureCollection {
  type?: string
  features?: unknown[]
}

export function buildGeoapifyPlacesUrl(params: {
  center: VenueSearchCenter
  radiusMeters: number
  categories: VenueCategory[]
  limit: number
  lang?: string
}): string {
  const { center, radiusMeters, categories, limit, lang = 'en' } = params
  const mappedCategories = Array.from(
    new Set(categories.map((cat) => GEOAPIFY_CATEGORY_MAP[cat]))
  )

  const url = new URL(GEOAPIFY_ENDPOINT)
  url.searchParams.set('categories', mappedCategories.join(','))
  // Geoapify spatial parameters strictly use longitude,latitude order
  url.searchParams.set(
    'filter',
    `circle:${center.longitude.toFixed(6)},${center.latitude.toFixed(6)},${Math.round(radiusMeters)}`
  )
  url.searchParams.set(
    'bias',
    `proximity:${center.longitude.toFixed(6)},${center.latitude.toFixed(6)}`
  )
  url.searchParams.set(
    'limit',
    String(Math.max(1, Math.min(limit, DEFAULT_LIMIT_PER_CENTER)))
  )
  url.searchParams.set('lang', lang)
  return url.toString()
}

export function parseGeoapifyFeatureCollection(
  payload: unknown,
  allowedCategories: Set<VenueCategory>
): RawProviderVenue[] {
  if (!payload || typeof payload !== 'object') {
    throw new VenueProviderError(
      'Geoapify returned an unexpected response.',
      502,
      'provider_unavailable'
    )
  }

  const collection = payload as GeoapifyFeatureCollection
  if (
    collection.type !== 'FeatureCollection' ||
    !Array.isArray(collection.features)
  ) {
    throw new VenueProviderError(
      'Geoapify returned an invalid GeoJSON payload.',
      502,
      'provider_unavailable'
    )
  }

  const results: RawProviderVenue[] = []

  for (const rawFeature of collection.features) {
    if (!rawFeature || typeof rawFeature !== 'object') continue
    const feature = rawFeature as GeoapifyFeature
    const props = feature.properties
    if (!props || typeof props !== 'object') continue

    const name = props.name?.trim()
    if (!name) continue

    const rawCats = Array.isArray(props.categories) ? props.categories : []
    const category = mapGeoapifyCategoriesToVenueCategory(rawCats)
    if (!category || !allowedCategories.has(category)) continue

    let longitude: number | undefined
    let latitude: number | undefined

    if (
      feature.geometry?.type === 'Point' &&
      Array.isArray(feature.geometry.coordinates) &&
      feature.geometry.coordinates.length >= 2
    ) {
      const [lonVal, latVal] = feature.geometry.coordinates
      if (typeof lonVal === 'number' && typeof latVal === 'number') {
        longitude = lonVal
        latitude = latVal
      }
    }

    if (
      (longitude === undefined || latitude === undefined) &&
      typeof props.lon === 'number' &&
      typeof props.lat === 'number'
    ) {
      longitude = props.lon
      latitude = props.lat
    }

    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !isValidGeoPoint({ latitude, longitude })
    ) {
      continue
    }

    const providerPlaceId = props.place_id?.trim() || ''
    if (!providerPlaceId) continue

    const address =
      props.formatted?.trim() ||
      [props.address_line1?.trim(), props.address_line2?.trim()]
        .filter((v): v is string => Boolean(v))
        .join(', ') ||
      null

    results.push({
      providerPlaceId,
      name,
      category,
      latitude,
      longitude,
      address,
      rating: null,
      reviewCount: null,
      priceLevel: null,
      website: props.website?.trim() || props.contact?.website?.trim() || null,
      phone: props.contact?.phone?.trim() || null,
      openingHours: props.opening_hours?.trim() || null,
      isOpen: null,
      imageUrl: null,
      sourceAttribution: GEOAPIFY_ATTRIBUTION,
    })
  }

  return results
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

export interface GeoapifyProviderOptions {
  fetcher?: typeof fetch
  apiKey?: string
  maxRetries?: number
  timeoutMs?: number
}

export class GeoapifyVenueProvider implements VenueProvider {
  readonly id = 'geoapify_places' as const
  private readonly fetcher: typeof fetch
  private readonly explicitApiKey?: string
  private readonly maxRetries: number
  private readonly timeoutMs: number

  constructor(options: GeoapifyProviderOptions = {}) {
    this.fetcher = options.fetcher ?? fetch
    this.explicitApiKey = options.apiKey
    this.maxRetries = options.maxRetries ?? 1
    this.timeoutMs = options.timeoutMs ?? PER_REQUEST_TIMEOUT_MS
  }

  private resolveApiKey(): string {
    if (this.explicitApiKey !== undefined) {
      if (!this.explicitApiKey.trim()) {
        throw new VenueProviderError(
          'Venue provider configuration is incomplete.',
          502,
          'provider_unavailable'
        )
      }
      return this.explicitApiKey.trim()
    }

    try {
      return getGeoapifyEnv().GEOAPIFY_API_KEY
    } catch {
      throw new VenueProviderError(
        'Venue provider configuration is incomplete.',
        502,
        'provider_unavailable'
      )
    }
  }

  private async fetchCenter(params: {
    apiKey: string
    center: VenueSearchCenter
    radiusMeters: number
    categories: VenueCategory[]
    limit: number
    signal?: AbortSignal
  }): Promise<{
    venues: RawProviderVenue[]
    httpStatus: number | null
    retries: number
  }> {
    const url = buildGeoapifyPlacesUrl(params)
    const allowedCategories = new Set(params.categories)
    const maxAttempts = this.maxRetries + 1

    let lastError: VenueProviderError | null = null
    let lastHttpStatus: number | null = null
    let retries = 0

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (params.signal?.aborted) {
        throw new VenueProviderError(
          'Venue search was cancelled.',
          502,
          'provider_unavailable'
        )
      }

      const timeoutSignal = AbortSignal.timeout(this.timeoutMs)
      const combinedSignal = params.signal
        ? AbortSignal.any([params.signal, timeoutSignal])
        : timeoutSignal

      let res: Response
      try {
        res = await this.fetcher(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'x-api-key': params.apiKey,
          },
          signal: combinedSignal,
          cache: 'no-store',
        })
        lastHttpStatus = res.status
      } catch (error) {
        if (params.signal?.aborted) {
          throw new VenueProviderError(
            'Venue search was cancelled.',
            502,
            'provider_unavailable'
          )
        }
        const isTimeout =
          error instanceof Error &&
          (error.name === 'TimeoutError' || error.name === 'AbortError')
        lastError = new VenueProviderError(
          isTimeout
            ? 'Venue provider timed out. Please try again.'
            : 'Unable to reach venue provider.',
          isTimeout ? 504 : 502,
          isTimeout ? 'provider_timeout' : 'provider_unavailable'
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          await sleep(250 + Math.random() * 150, params.signal)
          continue
        }
        break
      }

      // Permanent client/auth errors: do NOT retry
      if (res.status === 400) {
        throw new VenueProviderError(
          'Invalid venue search parameters.',
          502,
          'invalid_request'
        )
      }
      if (res.status === 401 || res.status === 403) {
        throw new VenueProviderError(
          'Venue provider authentication failed.',
          502,
          'provider_unavailable'
        )
      }

      if (res.status === 429) {
        lastError = new VenueProviderError(
          'Venue search is temporarily rate-limited. Please wait a moment.',
          429,
          'rate_limited'
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          await sleep(350 + Math.random() * 150, params.signal)
          continue
        }
        break
      }

      if (res.status >= 500) {
        lastError = new VenueProviderError(
          res.status === 504
            ? 'Venue provider timed out. Please try again.'
            : 'Venue provider is temporarily unavailable.',
          res.status === 504 ? 504 : 502,
          res.status === 504 ? 'provider_timeout' : 'provider_unavailable'
        )
        if (attempt < maxAttempts - 1) {
          retries += 1
          await sleep(250 + Math.random() * 150, params.signal)
          continue
        }
        break
      }

      if (!res.ok) {
        throw new VenueProviderError(
          'Venue provider returned an error.',
          502,
          'provider_unavailable'
        )
      }

      let json: unknown
      try {
        json = await res.json()
      } catch {
        throw new VenueProviderError(
          'Venue provider returned an invalid JSON response.',
          502,
          'provider_unavailable'
        )
      }

      return {
        venues: parseGeoapifyFeatureCollection(json, allowedCategories),
        httpStatus: lastHttpStatus,
        retries,
      }
    }

    throw (
      lastError ??
      new VenueProviderError(
        'Unable to reach venue provider.',
        502,
        'provider_unavailable'
      )
    )
  }

  async searchNearby(params: {
    centers: VenueSearchCenter[]
    radiusMeters: number
    categories: VenueCategory[]
    limit: number
    signal?: AbortSignal
    onAttemptMeta?: (meta: { httpStatus: number | null; retries: number }) => void
  }): Promise<RawProviderVenue[]> {
    const apiKey = this.resolveApiKey()
    // Request a full page (20) per center so neither center is truncated when 2 centers are queried;
    // Geoapify charges 1 credit per 20 results regardless of smaller limits.
    const perCenterLimit = DEFAULT_LIMIT_PER_CENTER

    const allVenues: RawProviderVenue[] = []
    let lastHttpStatus: number | null = null
    let totalRetries = 0

    for (const center of params.centers) {
      const outcome = await this.fetchCenter({
        apiKey,
        center,
        radiusMeters: params.radiusMeters,
        categories: params.categories,
        limit: perCenterLimit,
        signal: params.signal,
      })
      allVenues.push(...outcome.venues)
      lastHttpStatus = outcome.httpStatus
      totalRetries += outcome.retries
    }

    params.onAttemptMeta?.({
      httpStatus: lastHttpStatus,
      retries: totalRetries,
    })

    return allVenues
  }
}
