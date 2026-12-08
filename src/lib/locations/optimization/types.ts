export interface GeoPoint {
  latitude: number
  longitude: number
}

export interface OptimizationMetrics {
  latitude: number
  longitude: number
  totalDistanceMeters: number
  averageDistanceMeters: number
  maxDistanceMeters: number
  iterations: number
  converged: boolean
}

export interface ParticipantOptimizationDistance {
  userId: string
  fullName: string | null
  username: string | null
  geometricMedianDistanceMeters: number
  minimaxDistanceMeters: number
}

export interface RoomOptimizationResult {
  roomId: string
  participantCount: number
  calculatedAt: string
  algorithms: {
    geometricMedian: string
    minimax: string
  }
  convergenceStatus: 'converged' | 'partial' | 'non_unique'
  warnings: string[]
  geometricMedian: OptimizationMetrics
  minimax: OptimizationMetrics
  participants: ParticipantOptimizationDistance[]
}
