import type { GeoPoint } from './types'

// WGS84 mean Earth radius in meters
export const EARTH_RADIUS_METERS = 6_371_008.8

const DEG_TO_RAD = Math.PI / 180
const RAD_TO_DEG = 180 / Math.PI

export interface Vec3 {
  x: number
  y: number
  z: number
}

export function normalizeLongitude(lng: number): number {
  let normalized = ((lng + 180) % 360 + 360) % 360 - 180
  if (normalized === -180 && lng > 0) normalized = 180
  return normalized
}

export function isValidGeoPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.latitude) &&
    Number.isFinite(point.longitude) &&
    point.latitude >= -90 &&
    point.latitude <= 90 &&
    point.longitude >= -180 &&
    point.longitude <= 180
  )
}

export function toUnitVector(point: GeoPoint): Vec3 {
  const latRad = point.latitude * DEG_TO_RAD
  const lngRad = point.longitude * DEG_TO_RAD
  const cosLat = Math.cos(latRad)
  return {
    x: cosLat * Math.cos(lngRad),
    y: cosLat * Math.sin(lngRad),
    z: Math.sin(latRad),
  }
}

export function fromUnitVector(v: Vec3): GeoPoint {
  const norm = Math.hypot(v.x, v.y, v.z)
  if (norm === 0) {
    return { latitude: 0, longitude: 0 }
  }
  const x = v.x / norm
  const y = v.y / norm
  const z = Math.max(-1, Math.min(1, v.z / norm))
  const lat = Math.asin(z) * RAD_TO_DEG
  const lng = normalizeLongitude(Math.atan2(y, x) * RAD_TO_DEG)
  return {
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
  }
}

export function dotVec3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

export function normVec3(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z)
}

/**
 * Numerically stable central angle (radians in [0, PI]) between two unit vectors.
 * Uses chord length 2*asin(||a - b|| / 2), which avoids precision loss near 0 and PI.
 */
export function sphericalAngle(a: Vec3, b: Vec3): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dz = a.z - b.z
  const chord = Math.hypot(dx, dy, dz)
  return 2 * Math.asin(Math.min(1, chord / 2))
}

export function greatCircleDistanceMeters(a: GeoPoint, b: GeoPoint): number {
  return sphericalAngle(toUnitVector(a), toUnitVector(b)) * EARTH_RADIUS_METERS
}

export function unitVectorDistanceMeters(a: Vec3, b: Vec3): number {
  return sphericalAngle(a, b) * EARTH_RADIUS_METERS
}

/**
 * Exponential map on S^2: moves from unit vector `p` along tangent vector `tangent`.
 */
export function expMapSphere(p: Vec3, tangent: Vec3): Vec3 {
  const theta = normVec3(tangent)
  if (theta < 1e-12) return p
  const cosT = Math.cos(theta)
  const sinT = Math.sin(theta)
  const ux = tangent.x / theta
  const uy = tangent.y / theta
  const uz = tangent.z / theta
  const out = {
    x: cosT * p.x + sinT * ux,
    y: cosT * p.y + sinT * uy,
    z: cosT * p.z + sinT * uz,
  }
  const n = normVec3(out)
  return { x: out.x / n, y: out.y / n, z: out.z / n }
}

/**
 * Computes initial spherical mean on S^2.
 * Returns { point, isNearAntipodal } so callers can warn on balanced/antipodal configurations.
 */
export function sphericalMean(points: Vec3[]): {
  point: Vec3
  isNearAntipodal: boolean
} {
  let sx = 0
  let sy = 0
  let sz = 0
  for (const p of points) {
    sx += p.x
    sy += p.y
    sz += p.z
  }
  const n = normVec3({ x: sx, y: sy, z: sz })
  if (n < 1e-7) {
    return { point: points[0], isNearAntipodal: true }
  }
  return {
    point: { x: sx / n, y: sy / n, z: sz / n },
    isNearAntipodal: false,
  }
}

export function summarizeDistances(
  candidate: GeoPoint,
  points: GeoPoint[]
): {
  totalDistanceMeters: number
  averageDistanceMeters: number
  maxDistanceMeters: number
} {
  let total = 0
  let max = 0
  for (const pt of points) {
    const d = greatCircleDistanceMeters(candidate, pt)
    total += d
    if (d > max) max = d
  }
  return {
    totalDistanceMeters: total,
    averageDistanceMeters: points.length > 0 ? total / points.length : 0,
    maxDistanceMeters: max,
  }
}
