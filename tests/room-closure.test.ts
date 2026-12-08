import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { eq, inArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { isClosedRoomForNonHost } from '@/lib/rooms/constants'
import {
  closeRoomForHost,
  createRoomForUser,
  getAuthorizedRoom,
  joinRoomByPin,
} from '@/lib/rooms/service'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Close ${tag}`,
    username: `c_${tag.toLowerCase()}_${suffix}`.slice(0, 20),
    email: `close-${suffix}@example.com`,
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

describe('Stage 9 — Host Room Closure & Non-Host Redirection', () => {
  it('enforces host-only room closure in PostgreSQL and triggers non-host /dashboard redirect logic', async () => {
    const hostId = await createTestUser('host')
    const memberId = await createTestUser('mem')
    const outsiderId = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    const joined = await joinRoomByPin(memberId, created.pin)
    assert.equal(joined.ok, true)

    // Non-host member and outsider cannot close the room
    const memberClose = await closeRoomForHost(created.roomId, memberId)
    assert.equal(memberClose.ok, false)

    const outsiderClose = await closeRoomForHost(created.roomId, outsiderId)
    assert.equal(outsiderClose.ok, false)

    // Active room does not redirect member or host
    const activeMemberView = await getAuthorizedRoom(created.roomId, memberId)
    assert.ok(activeMemberView)
    assert.equal(activeMemberView.status, 'waiting')
    assert.equal(isClosedRoomForNonHost(activeMemberView), false)

    // Authorized host closes the room -> persisted as 'expired'
    const hostClose = await closeRoomForHost(created.roomId, hostId)
    assert.equal(hostClose.ok, true)

    const [dbRoom] = await db
      .select({ status: rooms.status })
      .from(rooms)
      .where(eq(rooms.id, created.roomId))
      .limit(1)
    assert.equal(dbRoom?.status, 'expired')

    // Non-host loading or receiving closed room state must redirect to /dashboard
    const closedMemberView = await getAuthorizedRoom(created.roomId, memberId)
    assert.ok(closedMemberView)
    assert.equal(closedMemberView.status, 'expired')
    assert.equal(isClosedRoomForNonHost(closedMemberView), true)

    // Host's post-closure room view is preserved
    const closedHostView = await getAuthorizedRoom(created.roomId, hostId)
    assert.ok(closedHostView)
    assert.equal(closedHostView.status, 'expired')
    assert.equal(isClosedRoomForNonHost(closedHostView), false)
  })

  it('redirects non-hosts when room status is completed or expiresAt has passed (unit/mocked)', () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const pastIso = new Date(Date.now() - 1000).toISOString()

    assert.equal(
      isClosedRoomForNonHost({
        viewerRole: 'member',
        status: 'waiting',
        expiresAt: futureIso,
      }),
      false
    )
    assert.equal(
      isClosedRoomForNonHost({
        viewerRole: 'member',
        status: 'completed',
        expiresAt: futureIso,
      }),
      true
    )
    assert.equal(
      isClosedRoomForNonHost({
        viewerRole: 'member',
        status: 'waiting',
        expiresAt: pastIso,
      }),
      true
    )
    assert.equal(
      isClosedRoomForNonHost({
        viewerRole: 'host',
        status: 'expired',
        expiresAt: pastIso,
      }),
      false
    )
  })
})
