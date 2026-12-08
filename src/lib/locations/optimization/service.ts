import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { participantLocations, profiles, roomMembers, rooms } from '@/lib/db/schema'
import { roomIdSchema } from '@/lib/rooms/validation'
import { greatCircleDistanceMeters } from './geo'
import { solveGeometricMedian } from './geometric-median'
import { solveMinimax } from './minimax'
import type { GeoPoint, RoomOptimizationResult } from './types'

export const MIN_PARTICIPANTS_FOR_OPTIMIZATION = 2

export async function calculateRoomOptimization(
  rawRoomId: string,
  userId: string
): Promise<
  | { ok: true; result: RoomOptimizationResult }
  | { ok: false; error: string; status: 400 | 404 }
> {
  const parsedId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedId.success) {
    return { ok: false, error: 'Invalid room identifier.', status: 400 }
  }

  const db = getDb()
  const roomId = parsedId.data

  const [membership] = await db
    .select({ id: roomMembers.id })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!membership) {
    return { ok: false, error: 'Room not found.', status: 404 }
  }

  const [room] = await db
    .select({
      id: rooms.id,
      status: rooms.status,
      expiresAt: rooms.expiresAt,
    })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1)

  if (!room) {
    return { ok: false, error: 'Room not found.', status: 404 }
  }

  if (
    room.expiresAt <= new Date() ||
    room.status === 'expired' ||
    room.status === 'completed'
  ) {
    return {
      ok: false,
      error: 'This room is closed or expired.',
      status: 400,
    }
  }

  const rows = await db
    .select({
      userId: participantLocations.userId,
      fullName: profiles.fullName,
      username: profiles.username,
      latitude: participantLocations.latitude,
      longitude: participantLocations.longitude,
    })
    .from(participantLocations)
    .innerJoin(profiles, eq(participantLocations.userId, profiles.id))
    .where(eq(participantLocations.roomId, roomId))
    .orderBy(asc(participantLocations.createdAt))

  if (rows.length < MIN_PARTICIPANTS_FOR_OPTIMIZATION) {
    return {
      ok: false,
      error: `At least ${MIN_PARTICIPANTS_FOR_OPTIMIZATION} participants must share their locations before calculating a meeting point.`,
      status: 400,
    }
  }

  const points: GeoPoint[] = rows.map((r) => ({
    latitude: r.latitude,
    longitude: r.longitude,
  }))

  const gm = solveGeometricMedian(points)
  const mm = solveMinimax(points)

  const gmPoint: GeoPoint = {
    latitude: gm.metrics.latitude,
    longitude: gm.metrics.longitude,
  }
  const mmPoint: GeoPoint = {
    latitude: mm.metrics.latitude,
    longitude: mm.metrics.longitude,
  }

  const warnings = Array.from(new Set([...gm.warnings, ...mm.warnings]))
  warnings.push(
    'Distances use spherical great-circle geometry (straight-line distance, not road travel time).'
  )

  const convergenceStatus: RoomOptimizationResult['convergenceStatus'] =
    gm.nonUnique || mm.nonUnique
      ? 'non_unique'
      : gm.metrics.converged && mm.metrics.converged
        ? 'converged'
        : 'partial'

  const participants = rows.map((r) => {
    const p: GeoPoint = { latitude: r.latitude, longitude: r.longitude }
    return {
      userId: r.userId,
      fullName: r.fullName,
      username: r.username,
      geometricMedianDistanceMeters: Math.round(
        greatCircleDistanceMeters(p, gmPoint)
      ),
      minimaxDistanceMeters: Math.round(greatCircleDistanceMeters(p, mmPoint)),
    }
  })

  return {
    ok: true,
    result: {
      roomId,
      participantCount: rows.length,
      calculatedAt: new Date().toISOString(),
      algorithms: {
        geometricMedian: 'spherical-weiszfeld-vardi-zhang',
        minimax: 'spherical-subgradient-1-center',
      },
      convergenceStatus,
      warnings,
      geometricMedian: gm.metrics,
      minimax: mm.metrics,
      participants,
    },
  }
}
