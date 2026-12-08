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
