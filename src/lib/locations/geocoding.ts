import { z } from 'zod'

export interface GeocodeSuggestion {
  id: string
  name: string
  displayName: string
  latitude: number
  longitude: number
}

const querySchema = z
  .string()
  .trim()
  .min(3, 'Enter at least 3 characters to search.')
  .max(120, 'Search query is too long.')

interface NominatimItem {
  place_id: number | string
  name?: string
  display_name: string
  lat: string
  lon: string
}

export async function searchPlaces(
  rawQuery: string
): Promise<
  | { ok: true; results: GeocodeSuggestion[] }
  | { ok: false; error: string; status: 400 | 429 | 502 }
> {
  const parsed = querySchema.safeParse(rawQuery)
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Invalid search query.',
      status: 400,
    }
  }

  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', parsed.data)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('limit', '5')

  try {
    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'WhereToMeet/1.0 (https://wheretomeet.app)',
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    })

    if (res.status === 429) {
      return {
        ok: false,
        error: 'Address search is temporarily busy. Please wait a moment.',
        status: 429,
      }
    }

    if (!res.ok) {
      return {
        ok: false,
        error: 'Unable to search addresses right now.',
        status: 502,
      }
    }

    const items = (await res.json()) as NominatimItem[]
    const results: GeocodeSuggestion[] = []

    for (const item of items) {
      const latitude = Number(item.lat)
      const longitude = Number(item.lon)
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue

      const fallbackName = item.display_name.split(',')[0]?.trim() || item.display_name
      results.push({
        id: String(item.place_id),
        name: item.name?.trim() || fallbackName,
        displayName: item.display_name,
        latitude,
        longitude,
      })
    }

    return { ok: true, results }
  } catch {
    return {
      ok: false,
      error: 'Address search timed out or failed. Try selecting on the map.',
      status: 502,
    }
  }
}
