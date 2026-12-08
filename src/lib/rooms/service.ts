import crypto from 'node:crypto'
import { and, asc, eq, sql } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import {
  participantLocations,
  profiles,
  roomMembers,
  rooms,
  type RoomMemberRole,
  type RoomStatus,
} from '@/lib/db/schema'
import {
  PIN_GENERATION_MAX_ATTEMPTS,
  ROOM_CAPACITY,
  ROOM_TTL_HOURS,
} from './constants'
import { bumpRoomLocationRevision } from './state'
import { inviteTokenSchema, roomIdSchema, roomPinSchema } from './validation'
import { recalculateRoomOptimizationOnLocationChange } from '@/lib/locations/optimization/service'

export interface RoomMemberInfo {
  userId: string
  fullName: string | null
  username: string | null
  role: RoomMemberRole
  joinedAt: string
}

export interface RoomDetails {
  id: string
  hostId: string
  pin: string
  inviteToken: string
  status: RoomStatus
  createdAt: string
  expiresAt: string
  capacity: number
  viewerRole: RoomMemberRole
  members: RoomMemberInfo[]
}

export function generateRoomPin(): string {
  return crypto.randomInt(0, 10000).toString().padStart(4, '0')
}

export function generateInviteToken(): string {
  return crypto.randomBytes(24).toString('base64url')
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const pgCode =
    'code' in error ? (error as { code?: string }).code : undefined
  const causeCode =
    'cause' in error &&
    error.cause &&
    typeof error.cause === 'object' &&
    'code' in error.cause
      ? (error.cause as { code?: string }).code
      : undefined
  return pgCode === '23505' || causeCode === '23505'
}

export async function createRoomForUser(userId: string): Promise<
  | { ok: true; roomId: string; pin: string; inviteToken: string; expiresAt: string }
  | { ok: false; error: string }
> {
  const db = getDb()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ROOM_TTL_HOURS * 60 * 60 * 1000)

  for (let attempt = 0; attempt < PIN_GENERATION_MAX_ATTEMPTS; attempt++) {
    const pin = generateRoomPin()
    const inviteToken = generateInviteToken()

    try {
      const created = await db.transaction(async (tx) => {
        const [room] = await tx
          .insert(rooms)
          .values({
            hostId: userId,
            pin,
            inviteToken,
            status: 'waiting',
            expiresAt,
          })
          .returning({
            id: rooms.id,
            pin: rooms.pin,
            inviteToken: rooms.inviteToken,
            expiresAt: rooms.expiresAt,
          })

        await tx.insert(roomMembers).values({
          roomId: room.id,
          userId,
          role: 'host',
        })

        return room
      })

      return {
        ok: true,
        roomId: created.id,
        pin: created.pin,
        inviteToken: created.inviteToken,
        expiresAt: created.expiresAt.toISOString(),
      }
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        continue
      }
      throw error
    }
  }

  return {
    ok: false,
    error: 'Could not allocate a unique room PIN. Please try again.',
  }
}

interface LockedRoomRow {
  id: string
  host_id: string
  status: RoomStatus
  expires_at: Date | string
}

export async function joinRoomByPin(
  userId: string,
  rawPin: string
): Promise<
  | { ok: true; roomId: string }
  | { ok: false; error: string; existingRoomId?: string }
> {
  const parsedPin = roomPinSchema.safeParse(rawPin)
  if (!parsedPin.success) {
    return {
      ok: false,
      error: parsedPin.error.issues[0]?.message ?? 'Enter a valid 4-digit PIN.',
    }
  }

  const db = getDb()
  const pin = parsedPin.data

  return db.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT id, host_id, status, expires_at
          FROM public.rooms
          WHERE pin = ${pin}
            AND status IN ('waiting', 'searching')
          FOR UPDATE`
    )

    const room = locked.rows[0] as unknown as LockedRoomRow | undefined
    if (!room) {
      return { ok: false, error: 'No active room found with that PIN.' }
    }

    const expiresAt = new Date(room.expires_at)
    if (expiresAt <= new Date()) {
      await tx
        .update(rooms)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(rooms.id, room.id))
      return { ok: false, error: 'This room has expired.' }
    }

    if (room.status !== 'waiting') {
      return {
        ok: false,
        error: 'This room is no longer accepting new participants.',
      }
    }

    const [existingMember] = await tx
      .select({ id: roomMembers.id })
      .from(roomMembers)
      .where(
        and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, userId))
      )
      .limit(1)

    if (existingMember || room.host_id === userId) {
      return {
        ok: false,
        error: 'You are already a member of this room.',
        existingRoomId: room.id,
      }
    }

    const countRes = await tx.execute(
      sql`SELECT count(*)::int AS count
          FROM public.room_members
          WHERE room_id = ${room.id}`
    )
    const memberCount = Number(
      (countRes.rows[0] as { count: number } | undefined)?.count ?? 0
    )

    if (memberCount >= ROOM_CAPACITY) {
      return { ok: false, error: 'This room has reached its maximum capacity.' }
    }

    await tx.insert(roomMembers).values({
      roomId: room.id,
      userId,
      role: 'member',
    })

    return { ok: true, roomId: room.id }
  })
}

export async function joinRoomByInviteToken(
  userId: string,
  rawToken: string
): Promise<
  | { ok: true; roomId: string; alreadyMember: boolean }
  | { ok: false; error: string }
> {
  const parsedToken = inviteTokenSchema.safeParse(rawToken)
  if (!parsedToken.success) {
    return { ok: false, error: 'This invitation link is invalid.' }
  }

  const db = getDb()
  const token = parsedToken.data

  return db.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT id, host_id, status, expires_at
          FROM public.rooms
          WHERE invite_token = ${token}
          FOR UPDATE`
    )

    const room = locked.rows[0] as unknown as LockedRoomRow | undefined
    if (!room) {
      return { ok: false, error: 'This invitation link is invalid or revoked.' }
    }

    const expiresAt = new Date(room.expires_at)
    if (expiresAt <= new Date()) {
      if (room.status !== 'expired') {
        await tx
          .update(rooms)
          .set({ status: 'expired', updatedAt: new Date() })
          .where(eq(rooms.id, room.id))
      }
      return { ok: false, error: 'This invitation link has expired.' }
    }

    if (room.status !== 'waiting') {
      return {
        ok: false,
        error: 'This room is closed or no longer accepting participants.',
      }
    }

    const [existingMember] = await tx
      .select({ id: roomMembers.id })
      .from(roomMembers)
      .where(
        and(eq(roomMembers.roomId, room.id), eq(roomMembers.userId, userId))
      )
      .limit(1)

    if (existingMember) {
      return { ok: true, roomId: room.id, alreadyMember: true }
    }

    const countRes = await tx.execute(
      sql`SELECT count(*)::int AS count
          FROM public.room_members
          WHERE room_id = ${room.id}`
    )
    const memberCount = Number(
      (countRes.rows[0] as { count: number } | undefined)?.count ?? 0
    )

    if (memberCount >= ROOM_CAPACITY) {
      return { ok: false, error: 'This room has reached its maximum capacity.' }
    }

    await tx.insert(roomMembers).values({
      roomId: room.id,
      userId,
      role: 'member',
    })

    return { ok: true, roomId: room.id, alreadyMember: false }
  })
}

export async function getAuthorizedRoom(
  rawRoomId: string,
  userId: string
): Promise<RoomDetails | null> {
  const parsedId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedId.success) return null

  const db = getDb()
  const roomId = parsedId.data

  const [membership] = await db
    .select({ role: roomMembers.role })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!membership) return null

  const [room] = await db
    .select()
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1)

  if (!room) return null

  let effectiveStatus = room.status
  if (
    room.expiresAt <= new Date() &&
    (room.status === 'waiting' || room.status === 'searching')
  ) {
    effectiveStatus = 'expired'
    await db
      .update(rooms)
      .set({ status: 'expired', updatedAt: new Date() })
      .where(eq(rooms.id, room.id))
  }

  const memberRows = await db
    .select({
      userId: roomMembers.userId,
      role: roomMembers.role,
      joinedAt: roomMembers.joinedAt,
      fullName: profiles.fullName,
      username: profiles.username,
    })
    .from(roomMembers)
    .innerJoin(profiles, eq(roomMembers.userId, profiles.id))
    .where(eq(roomMembers.roomId, roomId))
    .orderBy(asc(roomMembers.joinedAt))

  return {
    id: room.id,
    hostId: room.hostId,
    pin: room.pin,
    inviteToken: room.inviteToken,
    status: effectiveStatus,
    createdAt: room.createdAt.toISOString(),
    expiresAt: room.expiresAt.toISOString(),
    capacity: ROOM_CAPACITY,
    viewerRole: membership.role,
    members: memberRows.map((row) => ({
      userId: row.userId,
      fullName: row.fullName,
      username: row.username,
      role: row.role,
      joinedAt: row.joinedAt.toISOString(),
    })),
  }
}

export async function leaveRoomForUser(
  rawRoomId: string,
  userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsedId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedId.success) {
    return { ok: false, error: 'Invalid room identifier.' }
  }

  const db = getDb()
  const roomId = parsedId.data

  const [membership] = await db
    .select({ id: roomMembers.id, role: roomMembers.role })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, roomId), eq(roomMembers.userId, userId)))
    .limit(1)

  if (!membership) {
    return { ok: false, error: 'You are not a member of this room.' }
  }

  if (membership.role === 'host') {
    return {
      ok: false,
      error: 'Hosts cannot leave their own room. Close the room instead.',
    }
  }

  let hadLocation = false
  await db.transaction(async (tx) => {
    const deletedLocs = await tx
      .delete(participantLocations)
      .where(
        and(
          eq(participantLocations.roomId, roomId),
          eq(participantLocations.userId, userId)
        )
      )
      .returning({ id: participantLocations.id })

    if (deletedLocs.length > 0) {
      hadLocation = true
      await bumpRoomLocationRevision(tx, roomId)
    }

    await tx
      .delete(roomMembers)
      .where(
        and(
          eq(roomMembers.roomId, roomId),
          eq(roomMembers.userId, userId),
          eq(roomMembers.role, 'member')
        )
      )
  })

  if (hadLocation) {
    await recalculateRoomOptimizationOnLocationChange(roomId)
  }

  return { ok: true }
}

export async function closeRoomForHost(
  rawRoomId: string,
  userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsedId = roomIdSchema.safeParse(rawRoomId)
  if (!parsedId.success) {
    return { ok: false, error: 'Invalid room identifier.' }
  }

  const db = getDb()
  const roomId = parsedId.data

  const [updated] = await db
    .update(rooms)
    .set({ status: 'expired', updatedAt: new Date() })
    .where(and(eq(rooms.id, roomId), eq(rooms.hostId, userId)))
    .returning({ id: rooms.id })

  if (!updated) {
    return { ok: false, error: 'Only the room host can close this room.' }
  }

  return { ok: true }
}
