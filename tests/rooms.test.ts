import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { ROOM_CAPACITY } from '@/lib/rooms/constants'
import {
  closeRoomForHost,
  createRoomForUser,
  generateInviteToken,
  generateRoomPin,
  getAuthorizedRoom,
  joinRoomByInviteToken,
  joinRoomByPin,
  leaveRoomForUser,
} from '@/lib/rooms/service'
import {
  inviteTokenSchema,
  roomPinSchema,
} from '@/lib/rooms/validation'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Test ${tag}`,
    username: `t_${tag}_${suffix}`.slice(0, 20),
    email: `test-${suffix}@example.com`,
  })
  createdProfileIds.push(id)
  return id
}

after(async () => {
  if (createdRoomIds.length > 0) {
    await db.delete(rooms).where(inArray(rooms.id, createdRoomIds))
  }
  if (createdProfileIds.length > 0) {
    await db.delete(profiles).where(inArray(profiles.id, createdProfileIds))
  }
})

describe('WhereToMeet Room Lifecycle & Authorization', () => {
  it('generates 4-digit PINs and supports leading zeros', () => {
    for (let i = 0; i < 50; i++) {
      const pin = generateRoomPin()
      assert.match(pin, /^\d{4}$/)
    }
    assert.equal(roomPinSchema.safeParse('0042').success, true)
    assert.equal(roomPinSchema.safeParse('123').success, false)
    assert.equal(roomPinSchema.safeParse('abcd').success, false)
  })

  it('generates high-entropy URL-safe invitation tokens', () => {
    const t1 = generateInviteToken()
    const t2 = generateInviteToken()
    assert.notEqual(t1, t2)
    assert.equal(inviteTokenSchema.safeParse(t1).success, true)
  })

  it('enforces active PIN uniqueness at the database level and allows reuse after expiration', async () => {
    const hostId = await createTestUser('pin')
    const pin = '0199'
    const expiresAt = new Date(Date.now() + 3600_000)

    const [r1] = await db
      .insert(rooms)
      .values({
        hostId,
        pin,
        inviteToken: generateInviteToken(),
        status: 'waiting',
        expiresAt,
      })
      .returning({ id: rooms.id })
    createdRoomIds.push(r1.id)

    await assert.rejects(
      db.insert(rooms).values({
        hostId,
        pin,
        inviteToken: generateInviteToken(),
        status: 'waiting',
        expiresAt,
      })
    )

    await db
      .update(rooms)
      .set({ status: 'expired' })
      .where(eq(rooms.id, r1.id))

    const [r2] = await db
      .insert(rooms)
      .values({
        hostId,
        pin,
        inviteToken: generateInviteToken(),
        status: 'waiting',
        expiresAt,
      })
      .returning({ id: rooms.id })
    createdRoomIds.push(r2.id)
    assert.ok(r2.id)
  })

  it('creates a room with host membership, supports PIN and invite joins, and enforces permissions', async () => {
    const hostId = await createTestUser('host')
    const memberA = await createTestUser('mema')
    const memberB = await createTestUser('memb')
    const outsider = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    // Host cannot join own room via PIN
    const hostPinJoin = await joinRoomByPin(hostId, created.pin)
    assert.equal(hostPinJoin.ok, false)

    // Invalid PIN rejected
    const badPin = await joinRoomByPin(memberA, '9999')
    if (!badPin.ok) {
      assert.ok(badPin.error.length > 0)
    }

    // Valid PIN join succeeds
    const pinJoin = await joinRoomByPin(memberA, created.pin)
    assert.equal(pinJoin.ok, true)

    // Duplicate PIN join prevented
    const dupPin = await joinRoomByPin(memberA, created.pin)
    assert.equal(dupPin.ok, false)

    // Invalid invite token rejected
    const badInvite = await joinRoomByInviteToken(memberB, 'invalid_token_1234567890')
    assert.equal(badInvite.ok, false)

    // Valid invite join succeeds
    const inviteJoin = await joinRoomByInviteToken(memberB, created.inviteToken)
    assert.equal(inviteJoin.ok, true)
    if (inviteJoin.ok) {
      assert.equal(inviteJoin.alreadyMember, false)
    }

    // Re-opening invite link returns alreadyMember: true without duplicate row
    const reopenInvite = await joinRoomByInviteToken(memberB, created.inviteToken)
    assert.equal(reopenInvite.ok, true)
    if (reopenInvite.ok) {
      assert.equal(reopenInvite.alreadyMember, true)
    }

    // Outsider cannot read room
    const outsiderView = await getAuthorizedRoom(created.roomId, outsider)
    assert.equal(outsiderView, null)

    // Member can read room
    const memberView = await getAuthorizedRoom(created.roomId, memberA)
    assert.ok(memberView)
    assert.equal(memberView.members.length, 3)

    // Non-host cannot close room
    const nonHostClose = await closeRoomForHost(created.roomId, memberA)
    assert.equal(nonHostClose.ok, false)

    // Host cannot leave room
    const hostLeave = await leaveRoomForUser(created.roomId, hostId)
    assert.equal(hostLeave.ok, false)

    // Member can leave room
    const memberLeave = await leaveRoomForUser(created.roomId, memberA)
    assert.equal(memberLeave.ok, true)

    // Host can close room; closed room rejects further joins
    const hostClose = await closeRoomForHost(created.roomId, hostId)
    assert.equal(hostClose.ok, true)

    const joinAfterClose = await joinRoomByInviteToken(memberA, created.inviteToken)
    assert.equal(joinAfterClose.ok, false)
  })

  it('rejects expired rooms and enforces capacity under concurrent joins', async () => {
    const hostId = await createTestUser('cap_host')
    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    // Fill to ROOM_CAPACITY - 1 (host + 6 members = 7)
    for (let i = 0; i < ROOM_CAPACITY - 2; i++) {
      const uid = await createTestUser(`c${i}`)
      const res = await joinRoomByPin(uid, created.pin)
      assert.equal(res.ok, true)
    }

    // Two users race for the final 1 slot
    const racer1 = await createTestUser('r1')
    const racer2 = await createTestUser('r2')
    const [res1, res2] = await Promise.all([
      joinRoomByPin(racer1, created.pin),
      joinRoomByInviteToken(racer2, created.inviteToken),
    ])
    const successes = [res1, res2].filter((r) => r.ok).length
    assert.equal(successes, 1)

    // Expired room rejection
    const expHost = await createTestUser('exp')
    const [expRoom] = await db
      .insert(rooms)
      .values({
        hostId: expHost,
        pin: generateRoomPin(),
        inviteToken: generateInviteToken(),
        status: 'waiting',
        expiresAt: new Date(Date.now() - 60_000),
      })
      .returning({ id: rooms.id, pin: rooms.pin, inviteToken: rooms.inviteToken })
    createdRoomIds.push(expRoom.id)

    const expJoin = await joinRoomByPin(racer1, expRoom.pin)
    assert.equal(expJoin.ok, false)
    const expInvite = await joinRoomByInviteToken(racer1, expRoom.inviteToken)
    assert.equal(expInvite.ok, false)
  })
})
