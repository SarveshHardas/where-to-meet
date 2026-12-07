'use client'

import { useEffect, useState } from 'react'
import { Crosshair, MapPin, Search, Trash2 } from 'lucide-react'
import type { LocationSource } from '@/lib/db/schema'
import type { GeocodeSuggestion } from '@/lib/locations/geocoding'
import type { DraftLocationPin } from './RoomMap'

interface LocationSharePanelProps {
  roomId: string
  isActive: boolean
  hasSharedLocation: boolean
  draftPin: DraftLocationPin | null
  pickerActive: boolean
  onStartMapPicker: () => void
  onSelectDraft: (draft: DraftLocationPin | null) => void
  onLocationSaved: () => Promise<void>
}

const SOURCE_TEXT: Record<LocationSource, string> = {
  current_location: 'Current device location',
  map_selection: 'Selected on map',
  address_search: 'Address / place search',
}

export function LocationSharePanel({
  roomId,
  isActive,
  hasSharedLocation,
  draftPin,
  pickerActive,
  onStartMapPicker,
  onSelectDraft,
  onLocationSaved,
}: LocationSharePanelProps) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<GeocodeSuggestion[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)

  useEffect(() => {
    if (!searchOpen) return
    const trimmed = query.trim()
    if (trimmed.length < 3) {
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setIsSearching(true)
      setError(null)
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        )
        const payload = (await res.json()) as {
          results?: GeocodeSuggestion[]
          error?: string
        }
        if (!res.ok) {
          setError(payload.error ?? 'Address search failed.')
          setSuggestions([])
          return
        }
        setSuggestions(payload.results ?? [])
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setError('Network error while searching addresses.')
        }
      } finally {
        setIsSearching(false)
      }
    }, 450)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [query, searchOpen])

  function handleUseCurrentLocation() {
    setError(null)
    setWarning(null)
    setSearchOpen(false)

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Geolocation is not supported by your browser.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false)
        const { latitude, longitude, accuracy } = position.coords
        if (accuracy > 1000) {
          setWarning(
            `Low GPS accuracy (±${Math.round(accuracy)}m). Review or drag the pin on the map before confirming.`
          )
        }
        onSelectDraft({
          latitude,
          longitude,
          source: 'current_location',
          accuracyMeters: accuracy > 0 ? accuracy : null,
          label: null,
        })
      },
      (geoError) => {
        setIsLocating(false)
        if (geoError.code === geoError.PERMISSION_DENIED) {
          setError(
            'Location permission was denied. You can still select a spot on the map or search by address.'
          )
        } else if (geoError.code === geoError.TIMEOUT) {
          setError('Location request timed out. Try again or pick on the map.')
        } else {
          setError(
            'Unable to detect device location. Try selecting on the map or searching by address.'
          )
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 0,
      }
    )
  }

  async function handleConfirmSave() {
    if (!draftPin) return
    setError(null)
    setIsSaving(true)

    try {
      const res = await fetch(`/api/rooms/${roomId}/locations`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: draftPin.latitude,
          longitude: draftPin.longitude,
          source: draftPin.source,
          accuracyMeters:
            draftPin.source === 'current_location'
              ? (draftPin.accuracyMeters ?? null)
              : null,
          label: draftPin.label,
        }),
      })
      const payload = (await res.json()) as { error?: string }
      if (!res.ok) {
        setError(payload.error ?? 'Could not save location.')
        return
      }
      onSelectDraft(null)
      setSearchOpen(false)
      setQuery('')
      setSuggestions([])
      setWarning(null)
      await onLocationSaved()
    } catch {
      setError('Network error while saving location.')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleStopSharing() {
    setError(null)
    setWarning(null)
    setIsSaving(true)
    try {
      const res = await fetch(`/api/rooms/${roomId}/locations`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const payload = (await res.json()) as { error?: string }
        setError(payload.error ?? 'Could not stop sharing location.')
        return
      }
      onSelectDraft(null)
      await onLocationSaved()
    } catch {
      setError('Network error while withdrawing location.')
    } finally {
      setIsSaving(false)
    }
  }

  const visibleSuggestions = query.trim().length < 3 ? [] : suggestions

  if (!isActive) {
    return null
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-background p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-foreground">
            {hasSharedLocation ? 'Your Shared Location' : 'Share Your Location'}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Choose your current position or any starting point you plan to travel from.
          </p>
        </div>

        {hasSharedLocation && !draftPin && (
          <button
            type="button"
            onClick={handleStopSharing}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive hover:text-white disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Stop Sharing Location
          </button>
        )}
      </div>

      {/* Three Input Methods */}
      {!draftPin && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={isLocating}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-accent disabled:opacity-50"
          >
            <Crosshair className="h-4 w-4 text-accent" aria-hidden="true" />
            {isLocating ? 'Detecting...' : 'Use My Current Location'}
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null)
              setWarning(null)
              setSearchOpen(false)
              onStartMapPicker()
            }}
            className={
              pickerActive
                ? 'inline-flex items-center justify-center gap-2 rounded-md border border-accent bg-accent/10 px-4 py-2.5 text-xs font-medium text-accent'
                : 'inline-flex items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-accent'
            }
          >
            <MapPin className="h-4 w-4 text-accent" aria-hidden="true" />
            {pickerActive ? 'Click on Map Above' : 'Select on Map'}
          </button>

          <button
            type="button"
            onClick={() => {
              setError(null)
              setWarning(null)
              setSearchOpen((prev) => !prev)
            }}
            className={
              searchOpen
                ? 'inline-flex items-center justify-center gap-2 rounded-md border border-accent bg-accent/10 px-4 py-2.5 text-xs font-medium text-accent'
                : 'inline-flex items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 text-xs font-medium text-foreground transition-colors hover:border-accent'
            }
          >
            <Search className="h-4 w-4 text-accent" aria-hidden="true" />
            Search Address or Place
          </button>
        </div>
      )}

      {/* Method C: Address / Place Search */}
      {searchOpen && !draftPin && (
        <div className="space-y-3 rounded-md border border-border bg-surface p-4">
          <label
            htmlFor="place-search-input"
            className="block font-mono text-[11px] uppercase tracking-wider text-muted-foreground"
          >
            Search city, neighbourhood, address, or landmark
          </label>
          <input
            id="place-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Connaught Place, New Delhi or 350 5th Ave"
            className="w-full rounded-md border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-accent"
          />

          {isSearching && (
            <div className="space-y-2" aria-label="Searching places">
              <div className="h-9 w-full animate-pulse rounded-md bg-muted" />
              <div className="h-9 w-full animate-pulse rounded-md bg-muted" />
            </div>
          )}

          {!isSearching &&
            query.trim().length >= 3 &&
            visibleSuggestions.length === 0 &&
            !error && (
            <p className="text-xs text-muted-foreground">
              No matching places found. Try a broader query or select directly on the map.
            </p>
          )}

          {visibleSuggestions.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border bg-background">
              {visibleSuggestions.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDraft({
                        latitude: item.latitude,
                        longitude: item.longitude,
                        source: 'address_search',
                        label: item.displayName,
                      })
                      setSearchOpen(false)
                    }}
                    className="w-full px-3.5 py-2.5 text-left transition-colors hover:bg-surface"
                  >
                    <p className="text-xs font-medium text-foreground">
                      {item.name}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {item.displayName}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="font-mono text-[10px] text-muted-foreground">
            Search powered by OpenStreetMap Nominatim
          </p>
        </div>
      )}

      {/* Unified Confirmation Workflow */}
      {draftPin && (
        <div className="space-y-4 rounded-md border border-accent/40 bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                Confirm Selected Location · {SOURCE_TEXT[draftPin.source]}
              </p>
              {draftPin.label && (
                <p className="mt-1 text-sm font-medium text-foreground">
                  {draftPin.label}
                </p>
              )}
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Coordinates: {draftPin.latitude.toFixed(5)},{' '}
                {draftPin.longitude.toFixed(5)}
                {draftPin.source === 'current_location' &&
                draftPin.accuracyMeters
                  ? ` (±${Math.round(draftPin.accuracyMeters)}m)`
                  : ''}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                You can drag the dark pin on the map above to fine-tune before sharing.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={isSaving}
              className="rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
            >
              {isSaving ? 'Sharing...' : 'Confirm & Share Location'}
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectDraft(null)
                setWarning(null)
                setError(null)
              }}
              disabled={isSaving}
              className="rounded-md border border-border bg-background px-4 py-2 text-xs font-medium text-foreground transition-colors hover:border-foreground/40"
            >
              Back / Cancel
            </button>
          </div>
        </div>
      )}

      {warning && (
        <p
          role="status"
          className="rounded-md border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-foreground"
        >
          {warning}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  )
}
