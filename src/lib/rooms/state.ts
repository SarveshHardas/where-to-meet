import { eq, sql } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { roomStates } from '@/lib/db/schema'
import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'
import type {
  RoomVenuesResult,
  VenueCategoryGroup,
} from '@/lib/locations/venues/types'

export type OptimizationSyncStatus = 'idle' | 'ready' | 'stale' | 'insufficient'

export interface RoomSharedState {
  locationRevision: number
  optimizationStatus: OptimizationSyncStatus
  optimizationRevision: number
  optimization: RoomOptimizationResult | null
  venueCategory: VenueCategoryGroup
  venuesRevision: number
  venuesResult: RoomVenuesResult | null
}

type DbLike = ReturnType<typeof getDb>
type TxLike = Parameters<Parameters<DbLike['transaction']>[0]>[0]

export async function ensureRoomStateRow(
  executor: DbLike | TxLike,
  roomId: string
): Promise<void> {
  await executor
    .insert(roomStates)
    .values({ roomId })
    .onConflictDoNothing({ target: roomStates.roomId })
}

export async function bumpRoomLocationRevision(
  tx: TxLike,
  roomId: string
): Promise<void> {
  await ensureRoomStateRow(tx, roomId)
  await tx
    .update(roomStates)
    .set({
      locationRevision: sql`${roomStates.locationRevision} + 1`,
      optimizationStatus: 'stale',
      venuesResult: null,
      venuesRevision: 0,
      updatedAt: new Date(),
    })
    .where(eq(roomStates.roomId, roomId))
}

export async function getPersistedRoomState(
  roomId: string
): Promise<RoomSharedState> {
  const db = getDb()
  const [row] = await db
    .select()
    .from(roomStates)
    .where(eq(roomStates.roomId, roomId))
    .limit(1)

  if (!row) {
    return {
      locationRevision: 0,
      optimizationStatus: 'idle',
      optimizationRevision: 0,
      optimization: null,
      venueCategory: 'all',
      venuesRevision: 0,
      venuesResult: null,
    }
  }

  return {
    locationRevision: row.locationRevision,
    optimizationStatus: row.optimizationStatus as OptimizationSyncStatus,
    optimizationRevision: row.optimizationRevision,
    optimization: (row.optimization as RoomOptimizationResult | null) ?? null,
    venueCategory: (row.venueCategory as VenueCategoryGroup) || 'all',
    venuesRevision: row.venuesRevision,
    venuesResult: (row.venuesResult as RoomVenuesResult | null) ?? null,
  }
}
