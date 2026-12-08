'use client'

import { Compass, RefreshCw } from 'lucide-react'
import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'

interface OptimizationPanelProps {
  isActive: boolean
  sharedLocationCount: number
  optimization: RoomOptimizationResult | null
  isOutdated: boolean
  isCalculating: boolean
  error: string | null
  onCalculate: () => void
}

function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`
  }
  return `${(meters / 1000).toFixed(2)} km`
}

export function OptimizationPanel({
  isActive,
  sharedLocationCount,
  optimization,
  isOutdated,
  isCalculating,
  error,
  onCalculate,
}: OptimizationPanelProps) {
  if (!isActive) return null

  const canCalculate = sharedLocationCount >= 2

  return (
    <div className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
            Geospatial Engine
          </p>
          <h2 className="mt-1 font-heading text-lg font-semibold text-foreground">
            Find a Fair Meeting Point
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Calculates balanced coordinates from the locations currently shared
            by room members (minimum 2 required).
          </p>
        </div>

        <button
          type="button"
          onClick={onCalculate}
          disabled={!canCalculate || isCalculating}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isCalculating ? (
            <>
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Calculating...
            </>
          ) : optimization ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Recalculate
            </>
          ) : (
            <>
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Calculate Meeting Points
            </>
          )}
        </button>
      </div>

      {!canCalculate && (
        <p className="rounded-md border border-border bg-surface px-4 py-3 text-xs text-muted-foreground">
          {sharedLocationCount === 0
            ? 'No locations shared yet. At least 2 participants need to share a location before optimizing.'
            : '1 location shared so far. At least 1 more participant needs to share a location.'}
        </p>
      )}

      {isOutdated && optimization && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent/50 bg-accent/10 px-4 py-3 text-xs text-foreground"
        >
          <span>
            Participant locations changed since this calculation. Recalculate to
            update the meeting points.
          </span>
          <button
            type="button"
            onClick={onCalculate}
            disabled={!canCalculate || isCalculating}
            className="font-mono font-semibold text-accent underline underline-offset-4"
          >
            Recalculate now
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

      {isCalculating && !optimization && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-36 animate-pulse rounded-md border border-border bg-surface" />
          <div className="h-36 animate-pulse rounded-md border border-border bg-surface" />
        </div>
      )}

      {optimization && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Geometric Median */}
            <div className="rounded-md border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Recommended · Geometric Median
                </span>
                <span className="rounded-sm bg-[#b45309] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  GM
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Minimizes total group travel distance across all participants.
              </p>
              <p className="mt-2 font-mono text-xs text-foreground">
                {optimization.geometricMedian.latitude.toFixed(5)},{' '}
                {optimization.geometricMedian.longitude.toFixed(5)}
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 font-mono text-xs">
                <div>
                  <dt className="text-[10px] text-muted-foreground">Total</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(
                      optimization.geometricMedian.totalDistanceMeters
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-muted-foreground">Average</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(
                      optimization.geometricMedian.averageDistanceMeters
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-muted-foreground">Max</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(
                      optimization.geometricMedian.maxDistanceMeters
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Minimax */}
            <div className="rounded-md border border-border bg-surface p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-wider text-secondary-accent">
                  Minimax · Shortest Worst-Case
                </span>
                <span className="rounded-sm bg-[#1e3a5f] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                  MM
                </span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                Minimizes the longest individual straight-line distance.
              </p>
              <p className="mt-2 font-mono text-xs text-foreground">
                {optimization.minimax.latitude.toFixed(5)},{' '}
                {optimization.minimax.longitude.toFixed(5)}
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 font-mono text-xs">
                <div>
                  <dt className="text-[10px] text-muted-foreground">Max</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(optimization.minimax.maxDistanceMeters)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-muted-foreground">Total</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(optimization.minimax.totalDistanceMeters)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] text-muted-foreground">Average</dt>
                  <dd className="font-medium text-foreground">
                    {formatDistance(optimization.minimax.averageDistanceMeters)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Participant Distance Breakdown */}
          <div className="rounded-md border border-border bg-surface p-4">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              Participant Distance Comparison ({optimization.participantCount}{' '}
              participants)
            </p>
            <div className="divide-y divide-border border-y border-border">
              {optimization.participants.map((p) => (
                <div
                  key={p.userId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-medium text-foreground">
                      {p.fullName ?? 'Participant'}
                    </span>
                    {p.username && (
                      <span className="ml-1.5 font-mono text-muted-foreground">
                        @{p.username}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 font-mono">
                    <span className="text-foreground">
                      GM: {formatDistance(p.geometricMedianDistanceMeters)}
                    </span>
                    <span className="text-muted-foreground">
                      MM: {formatDistance(p.minimaxDistanceMeters)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {optimization.warnings.length > 0 && (
            <ul className="space-y-1 text-[11px] text-muted-foreground">
              {optimization.warnings.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
