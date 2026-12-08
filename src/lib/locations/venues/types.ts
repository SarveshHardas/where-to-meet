export type VenueCategory =
  | 'restaurant'
  | 'cafe'
  | 'fast_food'
  | 'food_court'
  | 'bakery'
  | 'mall'
  | 'cinema'
  | 'park'
  | 'plaza'
  | 'community_space'

export type VenueCategoryGroup =
  | 'all'
  | 'food_beverage'
  | 'shopping_entertainment'
  | 'outdoor_recreation'
  | 'meeting_places'

export type VenueProviderId = 'geoapify_places' | 'openstreetmap_overpass'

export interface NormalizedVenue {
  provider: VenueProviderId
  providerPlaceId: string
  name: string
  category: VenueCategory
  latitude: number
  longitude: number
  address: string | null
  distanceFromGeometricMedian: number
  distanceFromMinimax: number
  rating: number | null
  reviewCount: number | null
  priceLevel: number | null
  website: string | null
  phone: string | null
  openingHours: string | null
  isOpen: boolean | null
  imageUrl: string | null
  sourceAttribution: string
}

export interface RawProviderVenue {
  providerPlaceId: string
  name: string
  category: VenueCategory
  latitude: number
  longitude: number
  address: string | null
  rating: number | null
  reviewCount: number | null
  priceLevel: number | null
  website: string | null
  phone: string | null
  openingHours: string | null
  isOpen: boolean | null
  imageUrl: string | null
  sourceAttribution: string
}

export interface VenueSearchCenter {
  latitude: number
  longitude: number
}

export interface VenueProvider {
  readonly id: VenueProviderId
  searchNearby(params: {
    centers: VenueSearchCenter[]
    radiusMeters: number
    categories: VenueCategory[]
    limit: number
    signal?: AbortSignal
    onAttemptMeta?: (meta: { httpStatus: number | null; retries: number }) => void
  }): Promise<RawProviderVenue[]>
}

export interface RoomVenuesResult {
  roomId: string
  radiusUsedMeters: number
  expandedRadius: boolean
  categoryFilter: VenueCategoryGroup
  attribution: string
  cached: boolean
  stale?: boolean
  venues: NormalizedVenue[]
  calculatedAt: string
}
