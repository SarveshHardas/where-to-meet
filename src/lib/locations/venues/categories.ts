import type { VenueCategory, VenueCategoryGroup } from './types'

export const VENUE_CATEGORY_LABELS: Record<VenueCategory, string> = {
  restaurant: 'Restaurant',
  cafe: 'Cafe',
  fast_food: 'Fast Food',
  food_court: 'Food Court',
  bakery: 'Bakery',
  mall: 'Shopping Mall',
  cinema: 'Cinema',
  park: 'Park / Garden',
  plaza: 'Public Plaza',
  community_space: 'Community Space',
}

export const VENUE_CATEGORY_GROUPS: Record<
  VenueCategoryGroup,
  { label: string; categories: VenueCategory[] }
> = {
  all: {
    label: 'All Places',
    categories: [
      'restaurant',
      'cafe',
      'fast_food',
      'food_court',
      'bakery',
      'mall',
      'cinema',
      'park',
      'plaza',
      'community_space',
    ],
  },
  food_beverage: {
    label: 'Food & Drink',
    categories: ['restaurant', 'cafe', 'fast_food', 'food_court', 'bakery'],
  },
  shopping_entertainment: {
    label: 'Shopping & Cinema',
    categories: ['mall', 'cinema'],
  },
  outdoor_recreation: {
    label: 'Parks & Outdoors',
    categories: ['park'],
  },
  meeting_places: {
    label: 'Plazas & Community',
    categories: ['plaza', 'community_space'],
  },
}

export function mapOsmTagsToCategory(
  tags: Record<string, string | undefined>
): VenueCategory | null {
  const amenity = tags.amenity
  const shop = tags.shop
  const leisure = tags.leisure
  const place = tags.place

  if (amenity === 'restaurant') return 'restaurant'
  if (amenity === 'cafe') return 'cafe'
  if (amenity === 'fast_food') return 'fast_food'
  if (amenity === 'food_court') return 'food_court'
  if (shop === 'bakery' || amenity === 'bakery') return 'bakery'
  if (shop === 'mall' || shop === 'department_store') return 'mall'
  if (amenity === 'cinema') return 'cinema'
  if (
    leisure === 'park' ||
    leisure === 'garden' ||
    leisure === 'recreation_ground'
  ) {
    return 'park'
  }
  if (place === 'square') return 'plaza'
  if (amenity === 'community_centre' || amenity === 'arts_centre') {
    return 'community_space'
  }

  return null
}

export const GEOAPIFY_CATEGORY_MAP: Record<VenueCategory, string> = {
  restaurant: 'catering.restaurant',
  cafe: 'catering.cafe',
  fast_food: 'catering.fast_food',
  food_court: 'catering.food_court',
  bakery: 'commercial.food_and_drink.bakery',
  mall: 'commercial.shopping_mall',
  cinema: 'entertainment.cinema',
  park: 'leisure.park',
  plaza: 'tourism.sights',
  community_space: 'entertainment.culture',
}

export function mapGeoapifyCategoriesToVenueCategory(
  geoCategories: string[]
): VenueCategory | null {
  for (const raw of geoCategories) {
    if (raw.startsWith('catering.restaurant')) return 'restaurant'
    if (raw.startsWith('catering.cafe')) return 'cafe'
    if (raw.startsWith('catering.fast_food')) return 'fast_food'
    if (raw.startsWith('catering.food_court')) return 'food_court'
    if (raw.startsWith('commercial.food_and_drink.bakery')) return 'bakery'
    if (raw.startsWith('commercial.shopping_mall')) return 'mall'
    if (raw.startsWith('entertainment.cinema')) return 'cinema'
    if (raw.startsWith('leisure.park')) return 'park'
    if (raw.startsWith('tourism.sights')) return 'plaza'
    if (raw.startsWith('entertainment.culture')) return 'community_space'
  }
  return null
}
