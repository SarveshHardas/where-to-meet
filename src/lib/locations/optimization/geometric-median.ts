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
import type { GeoPoint, OptimizationMetrics } from './types'

export interface SolverOptions {
  maxIterations?: number
  toleranceRad?: number
}

export interface SolverResult {
  metrics: OptimizationMetrics
  warnings: string[]
  nonUnique: boolean
}

function sumAngles(candidate: Vec3, points: Vec3[]): number {
  let total = 0
  for (const p of points) {
    total += sphericalAngle(candidate, p)
  }
  return total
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

/**
 * Computes the spherical Geometric Median on S^2 using the modified Weiszfeld
 * algorithm (Vardi-Zhang coincidence handling) with backtracking line search.
 */
export function solveGeometricMedian(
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

  const maxIterations = options.maxIterations ?? 250
  const toleranceRad = options.toleranceRad ?? 1e-9
  const vectors = points.map(toUnitVector)
  const warnings: string[] = []

  // Check if all participants are at the exact same location
  const first = vectors[0]
  const allIdentical = vectors.every((v) => sphericalAngle(first, v) < 1e-9)
  if (allIdentical) {
    return {
      metrics: buildMetrics(points[0], points, 0, true),
      warnings,
      nonUnique: false,
    }
  }

  // Two-point special case: any point on the shortest great-circle arc has
  // equal sum of distances; return the great-circle midpoint for fairness.
  if (vectors.length === 2) {
    const sumVec = {
      x: vectors[0].x + vectors[1].x,
      y: vectors[0].y + vectors[1].y,
      z: vectors[0].z + vectors[1].z,
    }
    const norm = normVec3(sumVec)
    if (norm < 1e-7) {
      // Antipodal pair: infinitely many shortest great-circle midpoints
      const ortho =
        Math.abs(first.z) < 0.9
          ? { x: -first.y, y: first.x, z: 0 }
          : { x: 1, y: 0, z: 0 }
      const midpoint = fromUnitVector(ortho)
      warnings.push(
        'Participants are nearly antipodal; infinitely many equally optimal midpoints exist.'
      )
      return {
        metrics: buildMetrics(midpoint, points, 0, true),
        warnings,
        nonUnique: true,
      }
    }

    const midpoint = fromUnitVector({
      x: sumVec.x / norm,
      y: sumVec.y / norm,
      z: sumVec.z / norm,
    })
    return {
      metrics: buildMetrics(midpoint, points, 0, true),
      warnings,
      nonUnique: false,
    }
  }

  const init = sphericalMean(vectors)
  if (init.isNearAntipodal) {
    warnings.push(
      'Participant locations are nearly balanced around opposite sides of the Earth; solution may not be unique.'
    )
  }

  let current = init.point
  let currentObj = sumAngles(current, vectors)
  let converged = false
  let iterations = 0

  for (let iter = 1; iter <= maxIterations; iter++) {
    iterations = iter
    let rx = 0
    let ry = 0
    let rz = 0
    let weightSum = 0
    let coincidentCount = 0

    for (const v of vectors) {
      const theta = sphericalAngle(current, v)
      if (theta < 1e-9) {
        coincidentCount += 1
        continue
      }

      const sinTheta = Math.sin(theta)
      if (sinTheta < 1e-9) {
        // Near-antipodal point: contributes negligible directional gradient
        continue
      }

      const proj = dotVec3(current, v)
      const ux = (v.x - proj * current.x) / sinTheta
      const uy = (v.y - proj * current.y) / sinTheta
      const uz = (v.z - proj * current.z) / sinTheta

      rx += ux
      ry += uy
      rz += uz
      weightSum += 1 / theta
    }

    const rNorm = Math.hypot(rx, ry, rz)
    if (coincidentCount > 0 && rNorm <= coincidentCount + 1e-9) {
      converged = true
      break
    }

    if (weightSum === 0 || rNorm < toleranceRad) {
      converged = true
      break
    }

    const vardiScale =
      coincidentCount > 0 ? Math.max(0, 1 - coincidentCount / rNorm) : 1
    let stepVec: Vec3 = {
      x: (rx * vardiScale) / weightSum,
      y: (ry * vardiScale) / weightSum,
      z: (rz * vardiScale) / weightSum,
    }

    const stepNorm = normVec3(stepVec)
    if (stepNorm < toleranceRad) {
      converged = true
      break
    }

    // Clamp overly large tangent steps on the sphere
    if (stepNorm > 0.5) {
      const clampScale = 0.5 / stepNorm
      stepVec = {
        x: stepVec.x * clampScale,
        y: stepVec.y * clampScale,
        z: stepVec.z * clampScale,
      }
    }

    // Backtracking line search ensures monotonic non-increase of F(P)
    let accepted = false
    let alpha = 1
    for (let ls = 0; ls < 12; ls++) {
      const candidate = expMapSphere(current, {
        x: stepVec.x * alpha,
        y: stepVec.y * alpha,
        z: stepVec.z * alpha,
      })
      const nextObj = sumAngles(candidate, vectors)
      if (nextObj <= currentObj + 1e-12) {
        const relImprove =
          currentObj > 0 ? Math.abs(currentObj - nextObj) / currentObj : 0
        current = candidate
        currentObj = nextObj
        accepted = true
        if (alpha * stepNorm < toleranceRad || relImprove < 1e-11) {
          converged = true
        }
        break
      }
      alpha *= 0.5
    }

    if (converged || !accepted) {
      if (!accepted) converged = true
      break
    }
  }

  if (!converged) {
    warnings.push(
      'Geometric median reached the maximum iteration limit before full convergence.'
    )
  }

  return {
    metrics: buildMetrics(fromUnitVector(current), points, iterations, converged),
    warnings,
    nonUnique: init.isNearAntipodal,
  }
}
