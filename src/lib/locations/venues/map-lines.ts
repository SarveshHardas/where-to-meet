import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'
import type { ParticipantLocationInfo } from '@/lib/locations/service'

export interface MapLayerVisibility {
  participants: boolean
  gmMarker: boolean
  mmMarker: boolean
  gmLines: boolean
  mmLines: boolean
  venues: boolean
}

export const DEFAULT_MAP_LAYERS: MapLayerVisibility = {
  participants: true,
  gmMarker: true,
  mmMarker: true,
  gmLines: true,
  mmLines: true,
  venues: true,
}

export interface ParticipantConnectionLine {
  userId: string
  label: string
  gmPositions: [[number, number], [number, number]] | null
  mmPositions: [[number, number], [number, number]] | null
  gmDistanceMeters: number | null
  mmDistanceMeters: number | null
}

/**
 * Adjusts target longitude by +/-360 if the segment crosses the antimeridian,
 * so Leaflet renders the shortest straight segment across +/-180.
 */
export function unwrapAntimeridianSegment(
  from: [number, number],
  to: [number, number]
): [[number, number], [number, number]] {
  let targetLng = to[1]
  const diff = targetLng - from[1]
  if (diff > 180) targetLng -= 360
  else if (diff < -180) targetLng += 360
  return [from, [to[0], targetLng]]
}

function isCoincident(a: [number, number], b: [number, number]): boolean {
  return Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5
}

export function buildParticipantConnections(
  locations: ParticipantLocationInfo[],
  optimization: RoomOptimizationResult | null | undefined
): ParticipantConnectionLine[] {
  if (!optimization || locations.length === 0) return []

  const gmTarget: [number, number] = [
    optimization.geometricMedian.latitude,
    optimization.geometricMedian.longitude,
  ]
  const mmTarget: [number, number] = [
    optimization.minimax.latitude,
    optimization.minimax.longitude,
  ]

  const distanceByUser = new Map(
    optimization.participants.map((p) => [p.userId, p])
  )

  return locations.map((loc) => {
    const origin: [number, number] = [loc.latitude, loc.longitude]
    const distances = distanceByUser.get(loc.userId)
    const label = loc.fullName ?? loc.username ?? 'Participant'

    return {
      userId: loc.userId,
      label,
      gmPositions: isCoincident(origin, gmTarget)
        ? null
        : unwrapAntimeridianSegment(origin, gmTarget),
      mmPositions: isCoincident(origin, mmTarget)
        ? null
        : unwrapAntimeridianSegment(origin, mmTarget),
      gmDistanceMeters: distances?.geometricMedianDistanceMeters ?? null,
      mmDistanceMeters: distances?.minimaxDistanceMeters ?? null,
    }
  })
}
