import { and, asc, eq, sql } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import {
  participantLocations,
  profiles,
  roomMembers,
  rooms,
  type LocationSource,
} from '@/lib/db/schema'
import { roomIdSchema } from '@/lib/rooms/validation'
import { bumpRoomLocationRevision } from '@/lib/rooms/state'
import { recalculateRoomOptimizationOnLocationChange } from './optimization/service'
import { locationInputSchema, type LocationInput } from './validation'

export interface ParticipantLocationInfo {
  userId: string
  fullName: string | null
  username: string | null
  latitude: number
  longitude: number
  source: LocationSource
  accuracyMeters: number | null
  label: string | null
  updatedAt: string
}

export async function getAuthorizedRoomLocations(
  rawRoomId: string,
  userId: string
): Promise<ParticipantLocationInfo[] | null> {
  const parsedId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedId.success) return null

  const db = getDb()
  const roomId = parsedId.data

  const [membership] = await db
    .select({ id: roomMembers.id })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!membership) return null

  const rows = await db
    .select({
      userId: participantLocations.userId,
      fullName: profiles.fullName,
      username: profiles.username,
      latitude: participantLocations.latitude,
      longitude: participantLocations.longitude,
      source: participantLocations.source,
      accuracyMeters: participantLocations.accuracyMeters,
      label: participantLocations.label,
      updatedAt: participantLocations.updatedAt,
    })
    .from(participantLocations)
    .innerJoin(profiles, eq(participantLocations.userId, profiles.id))
    .where(eq(participantLocations.roomId, roomId))
    .orderBy(asc(participantLocations.createdAt))

  return rows.map((row) => ({
    userId: row.userId,
    fullName: row.fullName,
    username: row.username,
    latitude: row.latitude,
    longitude: row.longitude,
    source: row.source,
    accuracyMeters: row.accuracyMeters,
    label: row.label,
    updatedAt: row.updatedAt.toISOString(),
  }))
}

export async function upsertParticipantLocation(
  rawRoomId: string,
  userId: string,
  rawInput: unknown
): Promise<
  | { ok: true; location: ParticipantLocationInfo }
  | { ok: false; error: string; status: 400 | 403 | 404 }
> {
  const parsedRoomId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedRoomId.success) {
    return { ok: false, error: 'Invalid room identifier.', status: 400 }
  }

  const parsedInput = locationInputSchema.safeParse(rawInput)
  if (!parsedInput.success) {
    return {
      ok: false,
      error: parsedInput.error.issues[0]?.message ?? 'Invalid location data.',
      status: 400,
    }
  }

  const roomId = parsedRoomId.data
  const input: LocationInput = parsedInput.data
  const normalizedLabel = input.label?.trim() ? input.label.trim() : null
  const accuracyMeters =
    input.source === 'current_location' ? (input.accuracyMeters ?? null) : null

  const db = getDb()

  const result:
    | { ok: true; location: ParticipantLocationInfo }
    | { ok: false; error: string; status: 400 | 404 | 403 } = await db.transaction(async (tx) => {
    const [membership] = await tx
      .select({ id: roomMembers.id })
      .from(roomMembers)
      .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
      .limit(1)

    if (!membership) {
      return {
        ok: false,
        error: 'You are not an authorized member of this room.',
        status: 403,
      }
    }

    const [room] = await tx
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

    if (room.expiresAt <= new Date() || room.status === 'expired' || room.status === 'completed') {
      return {
        ok: false,
        error: 'This room is closed or expired.',
        status: 400,
      }
    }

    const now = new Date()
    const geoPointSql = sql`ST_SetSRID(ST_MakePoint(${input.longitude}, ${input.latitude}), 4326)::geography`

    await tx
      .insert(participantLocations)
      .values({
        roomId,
        userId,
        latitude: input.latitude,
        longitude: input.longitude,
        location: geoPointSql as unknown as string,
        source: input.source,
        accuracyMeters,
        label: normalizedLabel,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [participantLocations.roomId, participantLocations.userId],
        set: {
          latitude: input.latitude,
          longitude: input.longitude,
          location: geoPointSql as unknown as string,
          source: input.source,
          accuracyMeters,
          label: normalizedLabel,
          updatedAt: now,
        },
      })

    await bumpRoomLocationRevision(tx, roomId)

    const [profile] = await tx
      .select({
        fullName: profiles.fullName,
        username: profiles.username,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1)

    return {
      ok: true as const,
      location: {
        userId,
        fullName: profile?.fullName ?? null,
        username: profile?.username ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        source: input.source,
        accuracyMeters,
        label: normalizedLabel,
        updatedAt: now.toISOString(),
      },
    }
  })

  if (result.ok) {
    await recalculateRoomOptimizationOnLocationChange(roomId)
  }

  return result
}

export async function withdrawParticipantLocation(
  rawRoomId: string,
  userId: string
): Promise<{ ok: true } | { ok: false; error: string; status: 400 | 403 }> {
  const parsedRoomId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedRoomId.success) {
    return { ok: false, error: 'Invalid room identifier.', status: 400 }
  }

  const db = getDb()
  const roomId = parsedRoomId.data

  const [membership] = await db
    .select({ id: roomMembers.id })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!membership) {
    return {
      ok: false,
      error: 'You are not an authorized member of this room.',
      status: 403,
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(participantLocations)
      .where(
        and(
          eq(participantLocations.roomId, roomId),
          eq(participantLocations.userId, userId)
        )
      )

    await bumpRoomLocationRevision(tx, roomId)
  })

  await recalculateRoomOptimizationOnLocationChange(roomId)

  return { ok: true }
}
