'use client'

import { Clock, ExternalLink, MapPin, RefreshCw, Store } from 'lucide-react'
import {
  VENUE_CATEGORY_GROUPS,
  VENUE_CATEGORY_LABELS,
} from '@/lib/locations/venues/categories'
import type {
  RoomVenuesResult,
  VenueCategoryGroup,
} from '@/lib/locations/venues/types'

interface VenueDiscoveryPanelProps {
  isActive: boolean
  hasOptimization: boolean
  selectedCategory: VenueCategoryGroup
  venuesResult: RoomVenuesResult | null
  isOutdated: boolean
  isLoading: boolean
  error: string | null
  onSelectCategory: (group: VenueCategoryGroup) => void
  onDiscover: (group?: VenueCategoryGroup) => void
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(2)} km`
}

const CATEGORY_GROUP_KEYS = Object.keys(
  VENUE_CATEGORY_GROUPS
) as VenueCategoryGroup[]

export function VenueDiscoveryPanel({
  isActive,
  hasOptimization,
  selectedCategory,
  venuesResult,
  isOutdated,
  isLoading,
  error,
  onSelectCategory,
  onDiscover,
}: VenueDiscoveryPanelProps) {
  if (!isActive) return null

  return (
    <div className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
            Nearby Places
          </p>
          <h2 className="mt-1 font-heading text-lg font-semibold text-foreground">
            Discover Meeting Places
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Real-world venues around the calculated meeting points. Distances
            shown are straight-line geographical distances, not travel time.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onDiscover(selectedCategory)}
          disabled={!hasOptimization || isLoading}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Searching...
            </>
          ) : venuesResult ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh Venues
            </>
          ) : (
            <>
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Find Nearby Venues
            </>
          )}
        </button>
      </div>

      {/* Category Filters */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Venue categories">
        {CATEGORY_GROUP_KEYS.map((groupKey) => {
          const active = selectedCategory === groupKey
          return (
            <button
              key={groupKey}
              type="button"
              onClick={() => onSelectCategory(groupKey)}
              disabled={isLoading}
              className={
                active
                  ? 'rounded-md border border-accent bg-accent/10 px-3 py-1.5 font-mono text-xs font-medium text-accent'
                  : 'rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground'
              }
            >
              {VENUE_CATEGORY_GROUPS[groupKey].label}
            </button>
          )
        })}
      </div>

      {!hasOptimization && (
        <p className="rounded-md border border-border bg-surface px-4 py-3 text-xs text-muted-foreground">
          Calculate the Geometric Median and Minimax meeting points above
          before discovering nearby venues.
        </p>
      )}

      {isOutdated && venuesResult && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent/50 bg-accent/10 px-4 py-3 text-xs text-foreground"
        >
          <span>
            Room locations or optimization points changed. Refresh venues after
            recalculating.
          </span>
          <button
            type="button"
            onClick={() => onDiscover(selectedCategory)}
            disabled={!hasOptimization || isLoading}
            className="font-mono font-semibold text-accent underline underline-offset-4"
          >
            Refresh now
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-32 animate-pulse rounded-md border border-border bg-surface" />
          <div className="h-32 animate-pulse rounded-md border border-border bg-surface" />
          <div className="h-32 animate-pulse rounded-md border border-border bg-surface" />
          <div className="h-32 animate-pulse rounded-md border border-border bg-surface" />
        </div>
      )}

      {!isLoading && venuesResult && venuesResult.venues.length === 0 && (
        <div className="rounded-md border border-border bg-surface p-4 text-xs text-muted-foreground">
          No venues found for{' '}
          <span className="font-medium text-foreground">
            {VENUE_CATEGORY_GROUPS[venuesResult.categoryFilter].label}
          </span>{' '}
          within {(venuesResult.radiusUsedMeters / 1000).toFixed(1)} km of the
          calculated meeting points. Try selecting &ldquo;All Places&rdquo;.
        </div>
      )}

      {!isLoading && venuesResult && venuesResult.venues.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
            <span>
              Showing {venuesResult.venues.length} venue
              {venuesResult.venues.length === 1 ? '' : 's'} within{' '}
              {(venuesResult.radiusUsedMeters / 1000).toFixed(1)} km
              {venuesResult.expandedRadius ? ' (expanded radius)' : ''}
            </span>
            <span>{venuesResult.attribution}</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {venuesResult.venues.map((venue) => (
              <article
                key={venue.providerPlaceId}
                className="flex flex-col justify-between rounded-md border border-border bg-surface p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-base font-semibold text-foreground">
                      {venue.name}
                    </h3>
                    <span className="shrink-0 rounded-sm border border-border bg-background px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-secondary-accent">
                      {VENUE_CATEGORY_LABELS[venue.category]}
                    </span>
                  </div>

                  <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {venue.address ?? 'Street address not listed in OpenStreetMap'}
                    </span>
                  </p>

                  {venue.openingHours && (
                    <p className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{venue.openingHours}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 font-mono text-[11px]">
                  <div className="flex items-center gap-3">
                    <span className="text-foreground">
                      GM: {formatDistance(venue.distanceFromGeometricMedian)}
                    </span>
                    <span className="text-muted-foreground">
                      MM: {formatDistance(venue.distanceFromMinimax)}
                    </span>
                  </div>

                  {venue.website && (
                    <a
                      href={venue.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-accent hover:underline"
                    >
                      Website
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
