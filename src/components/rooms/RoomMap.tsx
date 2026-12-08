'use client'

import { useEffect, useMemo } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import type { LocationSource } from '@/lib/db/schema'
import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'
import type { ParticipantLocationInfo } from '@/lib/locations/service'
import { VENUE_CATEGORY_LABELS } from '@/lib/locations/venues/categories'
import type { NormalizedVenue } from '@/lib/locations/venues/types'

export interface DraftLocationPin {
  latitude: number
  longitude: number
  source: LocationSource
  label: string | null
  accuracyMeters?: number | null
}

interface RoomMapProps {
  locations: ParticipantLocationInfo[]
  currentUserId: string
  draftPin: DraftLocationPin | null
  pickerActive: boolean
  optimization?: RoomOptimizationResult | null
  venues?: NormalizedVenue[]
  onPickCoordinates?: (lat: number, lng: number) => void
}

const SOURCE_LABELS: Record<LocationSource, string> = {
  current_location: 'Current location',
  map_selection: 'Map-selected',
  address_search: 'Address-selected',
}

function getInitials(fullName: string | null, username: string | null): string {
  const source = fullName?.trim() || username?.trim() || '?'
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function createPinIcon(label: string, variant: 'self' | 'peer' | 'draft') {
  const bg =
    variant === 'draft'
      ? '#181816'
      : variant === 'self'
        ? '#c4502a'
        : '#2f5d50'
  const ring = variant === 'draft' ? '2px dashed #c4502a' : '2px solid #faf8f4'

  return L.divIcon({
    className: 'wtm-map-pin',
    html: `<div style="width:32px;height:32px;border-radius:9999px;background:${bg};color:#faf8f4;border:${ring};display:flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:11px;font-weight:600;box-shadow:0 2px 6px rgba(0,0,0,0.28);">${label}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  })
}

function createOptimizationIcon(label: 'GM' | 'MM') {
  const bg = label === 'GM' ? '#b45309' : '#1e3a5f'
  return L.divIcon({
    className: 'wtm-opt-pin',
    html: `<div style="width:34px;height:34px;border-radius:8px;background:${bg};color:#faf8f4;border:2px solid #faf8f4;display:flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:11px;font-weight:700;box-shadow:0 3px 8px rgba(0,0,0,0.32);">${label}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  })
}

function createVenueIcon() {
  return L.divIcon({
    className: 'wtm-venue-pin',
    html: `<div style="width:22px;height:22px;border-radius:6px;background:#0f766e;color:#faf8f4;border:2px solid #faf8f4;display:flex;align-items:center;justify-content:center;font-family:ui-monospace,monospace;font-size:10px;font-weight:700;box-shadow:0 2px 5px rgba(0,0,0,0.28);">V</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -11],
  })
}

function MapViewportController({
  locations,
  draftPin,
  optimization,
  venues,
}: {
  locations: ParticipantLocationInfo[]
  draftPin: DraftLocationPin | null
  optimization?: RoomOptimizationResult | null
  venues?: NormalizedVenue[]
}) {
  const map = useMap()

  useEffect(() => {
    if (draftPin) {
      map.setView([draftPin.latitude, draftPin.longitude], Math.max(map.getZoom(), 13), {
        animate: true,
      })
      return
    }

    const points: [number, number][] = locations.map((loc) => [
      loc.latitude,
      loc.longitude,
    ])
    if (optimization) {
      points.push([
        optimization.geometricMedian.latitude,
        optimization.geometricMedian.longitude,
      ])
      points.push([
        optimization.minimax.latitude,
        optimization.minimax.longitude,
      ])
    }
    if (venues && venues.length > 0) {
      for (const v of venues) {
        points.push([v.latitude, v.longitude])
      }
    }

    if (points.length === 0) {
      map.setView([20, 0], 2, { animate: false })
      return
    }

    if (points.length === 1) {
      map.setView(points[0], 13, { animate: true })
      return
    }

    const bounds = L.latLngBounds(points)
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14, animate: true })
  }, [draftPin, locations, map, optimization, venues])

  return null
}

function MapClickPicker({
  active,
  onPick,
}: {
  active: boolean
  onPick?: (lat: number, lng: number) => void
}) {
  useMapEvents({
    click(event) {
      if (!active || !onPick) return
      onPick(event.latlng.lat, event.latlng.lng)
    },
  })
  return null
}

export function RoomMap({
  locations,
  currentUserId,
  draftPin,
  pickerActive,
  optimization = null,
  venues = [],
  onPickCoordinates,
}: RoomMapProps) {
  const draftIcon = useMemo(() => createPinIcon('PIN', 'draft'), [])
  const gmIcon = useMemo(() => createOptimizationIcon('GM'), [])
  const mmIcon = useMemo(() => createOptimizationIcon('MM'), [])
  const venueIcon = useMemo(() => createVenueIcon(), [])

  const optPointsOverlap = Boolean(
    optimization &&
      Math.abs(
        optimization.geometricMedian.latitude - optimization.minimax.latitude
      ) < 0.0005 &&
      Math.abs(
        optimization.geometricMedian.longitude -
          optimization.minimax.longitude
      ) < 0.0005
  )

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
        <span>
          {pickerActive
            ? 'Map Picker Active · Click anywhere to place pin'
            : `Shared Room Map · ${locations.length} location${locations.length === 1 ? '' : 's'}`}
        </span>
        <span className="text-foreground">OpenStreetMap</span>
      </div>

      <div className="relative h-[340px] w-full sm:h-[400px]">
        <MapContainer
          center={[20, 0]}
          zoom={2}
          scrollWheelZoom
          className="h-full w-full z-0"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapViewportController
            locations={locations}
            draftPin={draftPin}
            optimization={optimization}
            venues={venues}
          />
          <MapClickPicker active={pickerActive} onPick={onPickCoordinates} />

          {locations.map((loc) => {
            const isSelf = loc.userId === currentUserId
            const initials = getInitials(loc.fullName, loc.username)
            const icon = createPinIcon(initials, isSelf ? 'self' : 'peer')

            return (
              <Marker
                key={loc.userId}
                position={[loc.latitude, loc.longitude]}
                icon={icon}
              >
                <Popup>
                  <div className="min-w-[160px] space-y-1 text-xs">
                    <p className="font-semibold text-zinc-900">
                      {loc.fullName ?? 'Participant'}
                      {isSelf ? ' (You)' : ''}
                    </p>
                    {loc.username && (
                      <p className="font-mono text-[11px] text-zinc-500">
                        @{loc.username}
                      </p>
                    )}
                    <p className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-700">
                      {SOURCE_LABELS[loc.source]}
                    </p>
                    {loc.label && (
                      <p className="text-[11px] text-zinc-600">{loc.label}</p>
                    )}
                    {loc.source === 'current_location' &&
                      loc.accuracyMeters !== null && (
                        <p className="font-mono text-[10px] text-zinc-500">
                          Accuracy: ±{Math.round(loc.accuracyMeters)}m
                        </p>
                      )}
                  </div>
                </Popup>
              </Marker>
            )
          })}

          {optimization && (
            <Marker
              position={[
                optimization.geometricMedian.latitude,
                optimization.geometricMedian.longitude,
              ]}
              icon={gmIcon}
            >
              <Popup>
                <div className="min-w-[170px] space-y-1 text-xs">
                  <p className="font-semibold text-zinc-900">
                    Geometric Median (Recommended)
                  </p>
                  <p className="text-[11px] text-zinc-600">
                    Minimizes total group travel distance.
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {optimization.geometricMedian.latitude.toFixed(4)},{' '}
                    {optimization.geometricMedian.longitude.toFixed(4)}
                  </p>
                  {optPointsOverlap && (
                    <p className="font-mono text-[10px] text-amber-700">
                      Coincides with Minimax point.
                    </p>
                  )}
                </div>
              </Popup>
            </Marker>
          )}

          {optimization && !optPointsOverlap && (
            <Marker
              position={[
                optimization.minimax.latitude,
                optimization.minimax.longitude,
              ]}
              icon={mmIcon}
            >
              <Popup>
                <div className="min-w-[170px] space-y-1 text-xs">
                  <p className="font-semibold text-zinc-900">
                    Minimax Fairness Point
                  </p>
                  <p className="text-[11px] text-zinc-600">
                    Minimizes longest individual distance.
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {optimization.minimax.latitude.toFixed(4)},{' '}
                    {optimization.minimax.longitude.toFixed(4)}
                  </p>
                </div>
              </Popup>
            </Marker>
          )}

          {venues.map((venue) => (
            <Marker
              key={venue.providerPlaceId}
              position={[venue.latitude, venue.longitude]}
              icon={venueIcon}
            >
              <Popup>
                <div className="min-w-[170px] space-y-1 text-xs">
                  <p className="font-semibold text-zinc-900">{venue.name}</p>
                  <p className="inline-block rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] uppercase text-teal-800">
                    {VENUE_CATEGORY_LABELS[venue.category]}
                  </p>
                  {venue.address && (
                    <p className="text-[11px] text-zinc-600">{venue.address}</p>
                  )}
                  <p className="font-mono text-[10px] text-zinc-500">
                    GM: {(venue.distanceFromGeometricMedian / 1000).toFixed(2)} km · MM:{' '}
                    {(venue.distanceFromMinimax / 1000).toFixed(2)} km
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}

          {draftPin && (
            <Marker
              position={[draftPin.latitude, draftPin.longitude]}
              icon={draftIcon}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  if (!onPickCoordinates) return
                  const pos = event.target.getLatLng()
                  onPickCoordinates(pos.lat, pos.lng)
                },
              }}
            >
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-zinc-900">
                    Selected Location (Draft)
                  </p>
                  <p className="font-mono text-[11px] text-zinc-600">
                    Drag pin to adjust before confirming.
                  </p>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>

        {locations.length === 0 && !draftPin && !pickerActive && (
          <div className="pointer-events-none absolute inset-x-4 bottom-4 z-[400] flex justify-center">
            <p className="rounded-md border border-border bg-background/95 px-3.5 py-2 text-xs text-muted-foreground shadow-sm">
              No participant locations shared yet. Share your starting point below.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
