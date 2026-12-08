import {
  dotVec3,
  expMapSphere,
  fromUnitVector,
  isValidGeoPoint,
  normVec3,
  sphericalAngle,
  sphericalMean,
  summarizeDistances,
  toUnitVector,
  type Vec3,
} from './geo'
import type { SolverOptions, SolverResult } from './geometric-median'
import type { GeoPoint, OptimizationMetrics } from './types'

function maxAngle(candidate: Vec3, points: Vec3[]): number {
  let maxTheta = 0
  for (const p of points) {
    const theta = sphericalAngle(candidate, p)
    if (theta > maxTheta) maxTheta = theta
  }
  return maxTheta
}

function buildMetrics(
  point: GeoPoint,
  points: GeoPoint[],
  iterations: number,
  converged: boolean
): OptimizationMetrics {
  const summary = summarizeDistances(point, points)
  return {
    latitude: point.latitude,
    longitude: point.longitude,
    totalDistanceMeters: Math.round(summary.totalDistanceMeters),
    averageDistanceMeters: Math.round(summary.averageDistanceMeters),
    maxDistanceMeters: Math.round(summary.maxDistanceMeters),
    iterations,
    converged,
  }
}

function farthestPairMidpoint(vectors: Vec3[]): {
  midpoint: Vec3
  antipodal: boolean
} {
  let maxTheta = -1
  let pairA = vectors[0]
  let pairB = vectors[1]

  for (let i = 0; i < vectors.length; i++) {
    for (let j = i + 1; j < vectors.length; j++) {
      const theta = sphericalAngle(vectors[i], vectors[j])
      if (theta > maxTheta) {
        maxTheta = theta
        pairA = vectors[i]
        pairB = vectors[j]
      }
    }
  }

  const sx = pairA.x + pairB.x
  const sy = pairA.y + pairB.y
  const sz = pairA.z + pairB.z
  const norm = Math.hypot(sx, sy, sz)
  if (norm < 1e-7) {
    const ortho =
      Math.abs(pairA.z) < 0.9
        ? { x: -pairA.y, y: pairA.x, z: 0 }
        : { x: 1, y: 0, z: 0 }
    const oNorm = normVec3(ortho)
    return {
      midpoint: { x: ortho.x / oNorm, y: ortho.y / oNorm, z: ortho.z / oNorm },
      antipodal: true,
    }
  }
  return {
    midpoint: { x: sx / norm, y: sy / norm, z: sz / norm },
    antipodal: false,
  }
}

/**
 * Computes the spherical Minimax (1-center) meeting point on S^2 that minimizes
 * max_i d(P, Pi), using Riemannian subgradient descent with active-set averaging
 * and best-so-far backtracking.
 */
export function solveMinimax(
  points: GeoPoint[],
  options: SolverOptions = {}
): SolverResult {
  if (points.length < 2) {
    throw new Error('At least 2 participant locations are required.')
  }
  for (const pt of points) {
    if (!isValidGeoPoint(pt)) {
      throw new Error('Invalid geographic coordinate encountered.')
    }
  }

  const maxIterations = options.maxIterations ?? 400
  const toleranceRad = options.toleranceRad ?? 1e-9
  const vectors = points.map(toUnitVector)
  const warnings: string[] = []

  const first = vectors[0]
  if (vectors.every((v) => sphericalAngle(first, v) < 1e-9)) {
    return {
      metrics: buildMetrics(points[0], points, 0, true),
      warnings,
      nonUnique: false,
    }
  }

  const diameter = farthestPairMidpoint(vectors)
  if (vectors.length === 2) {
    if (diameter.antipodal) {
      warnings.push(
        'Participants are nearly antipodal; infinitely many minimax midpoints exist.'
      )
    }
    return {
      metrics: buildMetrics(
        fromUnitVector(diameter.midpoint),
        points,
        0,
        true
      ),
      warnings,
      nonUnique: diameter.antipodal,
    }
  }

  const meanInit = sphericalMean(vectors)
  const candidates = [meanInit.point, diameter.midpoint]
  let current = candidates[0]
  let currentObj = maxAngle(current, vectors)
  for (const c of candidates.slice(1)) {
    const obj = maxAngle(c, vectors)
    if (obj < currentObj) {
      current = c
      currentObj = obj
    }
  }

  let bestPoint = current
  let bestObj = currentObj
  let converged = false
  let iterations = 0
  let nonUnique = meanInit.isNearAntipodal || diameter.antipodal

  if (nonUnique) {
    warnings.push(
      'Participant locations span nearly opposite sides of the Earth; minimax center may not be unique.'
    )
  }

  for (let iter = 1; iter <= maxIterations; iter++) {
    iterations = iter
    const activeTol = Math.max(1e-6, currentObj * 1e-6)
    let dx = 0
    let dy = 0
    let dz = 0
    let activeCount = 0

    for (const v of vectors) {
      const theta = sphericalAngle(current, v)
      if (currentObj - theta <= activeTol && theta > 1e-9) {
        const sinTheta = Math.sin(theta)
        if (sinTheta < 1e-9) continue
        const proj = dotVec3(current, v)
        dx += (v.x - proj * current.x) / sinTheta
        dy += (v.y - proj * current.y) / sinTheta
        dz += (v.z - proj * current.z) / sinTheta
        activeCount += 1
      }
    }

    if (activeCount === 0) {
      converged = true
      break
    }

    const dir = { x: dx / activeCount, y: dy / activeCount, z: dz / activeCount }
    const dirNorm = normVec3(dir)

    if (dirNorm < 1e-7) {
      converged = true
      break
    }

    const unitDir = {
      x: dir.x / dirNorm,
      y: dir.y / dirNorm,
      z: dir.z / dirNorm,
    }

    // Try geometrically decreasing step sizes to strictly improve or maintain bestObj
    const baseStep = Math.min(0.35, currentObj * 0.5) / Math.sqrt(iter)
    let improved = false
    for (let ls = 0; ls < 10; ls++) {
      const step = baseStep * Math.pow(0.5, ls)
      if (step < toleranceRad) break

      const candidate = expMapSphere(current, {
        x: unitDir.x * step,
        y: unitDir.y * step,
        z: unitDir.z * step,
      })
      const obj = maxAngle(candidate, vectors)
      if (obj < bestObj - 1e-12) {
        const diff = bestObj - obj
        bestPoint = candidate
        bestObj = obj
        current = candidate
        currentObj = obj
        improved = true
        if (diff < toleranceRad) {
          converged = true
        }
        break
      }
    }

    if (converged) break
    if (!improved) {
      // No improving step found along subgradient direction -> stationary
      converged = true
      break
    }
  }

  if (bestObj > Math.PI - 1e-4) {
    nonUnique = true
  }

  return {
    metrics: buildMetrics(fromUnitVector(bestPoint), points, iterations, converged),
    warnings,
    nonUnique,
  }
}
