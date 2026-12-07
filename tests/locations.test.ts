import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { inArray } from 'drizzle-orm'
import { Pool } from 'pg'
import { getDb } from '@/lib/db'
import { profiles, rooms } from '@/lib/db/schema'
import { getPublicEnv } from '@/lib/env'
import {
  getAuthorizedRoomLocations,
  upsertParticipantLocation,
  withdrawParticipantLocation,
} from '@/lib/locations/service'
import {
  createRoomForUser,
  joinRoomByPin,
  leaveRoomForUser,
} from '@/lib/rooms/service'

const db = getDb()
const createdProfileIds: string[] = []
const createdRoomIds: string[] = []

async function createTestUser(tag: string): Promise<string> {
  const id = crypto.randomUUID()
  const suffix = id.slice(0, 8)
  await db.insert(profiles).values({
    id,
    fullName: `Loc ${tag}`,
    username: `l_${tag}_${suffix}`.slice(0, 20),
    email: `loc-${suffix}@example.com`,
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

describe('Participant Location Sharing, Validation & Authorization', () => {
  it('saves, updates, and withdraws locations while rejecting invalid coordinates and non-members', async () => {
    const hostId = await createTestUser('host')
    const memberId = await createTestUser('mem')
    const outsiderId = await createTestUser('out')

    const created = await createRoomForUser(hostId)
    assert.equal(created.ok, true)
    if (!created.ok) return
    createdRoomIds.push(created.roomId)

    const joined = await joinRoomByPin(memberId, created.pin)
    assert.equal(joined.ok, true)

    // Invalid latitude / longitude / source / accuracy rejected
    const badLat = await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 95,
      longitude: 77.2,
      source: 'map_selection',
    })
    assert.equal(badLat.ok, false)

    const badLng = await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 28.6,
      longitude: -185,
      source: 'map_selection',
    })
    assert.equal(badLng.ok, false)

    const badAcc = await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 28.6,
      longitude: 77.2,
      source: 'map_selection',
      accuracyMeters: 25,
    })
    assert.equal(badAcc.ok, false)

    // Non-member cannot submit or read locations
    const outsiderSubmit = await upsertParticipantLocation(
      created.roomId,
      outsiderId,
      {
        latitude: 28.6139,
        longitude: 77.209,
        source: 'map_selection',
      }
    )
    assert.equal(outsiderSubmit.ok, false)
    if (!outsiderSubmit.ok) assert.equal(outsiderSubmit.status, 403)

    const outsiderRead = await getAuthorizedRoomLocations(
      created.roomId,
      outsiderId
    )
    assert.equal(outsiderRead, null)

    // Host shares current_location, member shares address_search
    const hostShare = await upsertParticipantLocation(created.roomId, hostId, {
      latitude: 19.076,
      longitude: 72.8777,
      source: 'current_location',
      accuracyMeters: 18.5,
    })
    assert.equal(hostShare.ok, true)

    const memberShare = await upsertParticipantLocation(
      created.roomId,
      memberId,
      {
        latitude: 21.1458,
        longitude: 79.0882,
        source: 'address_search',
        label: 'Nagpur, Maharashtra, India',
      }
    )
    assert.equal(memberShare.ok, true)

    // Member updates their own location (still 2 total rows, host untouched)
    const memberUpdate = await upsertParticipantLocation(
      created.roomId,
      memberId,
      {
        latitude: 18.5204,
        longitude: 73.8567,
        source: 'map_selection',
      }
    )
    assert.equal(memberUpdate.ok, true)

    const list = await getAuthorizedRoomLocations(created.roomId, hostId)
    assert.ok(list)
    assert.equal(list.length, 2)
    const hostLoc = list.find((l) => l.userId === hostId)
    const memLoc = list.find((l) => l.userId === memberId)
    assert.equal(hostLoc?.latitude, 19.076)
    assert.equal(memLoc?.latitude, 18.5204)
    assert.equal(memLoc?.source, 'map_selection')

    // Host withdraws own location; member location remains
    const hostWithdraw = await withdrawParticipantLocation(
      created.roomId,
      hostId
    )
    assert.equal(hostWithdraw.ok, true)

    const afterWithdraw = await getAuthorizedRoomLocations(
      created.roomId,
      memberId
    )
    assert.ok(afterWithdraw)
    assert.equal(afterWithdraw.length, 1)
    assert.equal(afterWithdraw[0]?.userId, memberId)

    // Member leaves room -> their location is removed and they lose access
    const left = await leaveRoomForUser(created.roomId, memberId)
    assert.equal(left.ok, true)

    const memberAfterLeave = await getAuthorizedRoomLocations(
      created.roomId,
      memberId
    )
    assert.equal(memberAfterLeave, null)

    const hostSeesEmpty = await getAuthorizedRoomLocations(
      created.roomId,
      hostId
    )
    assert.ok(hostSeesEmpty)
    assert.equal(hostSeesEmpty.length, 0)
  })

  it('enforces RLS and Realtime publication on participant_locations', async () => {
    const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } =
      getPublicEnv()
    const sb = createClient(
      NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false } }
    )
    const { data } = await sb.from('participant_locations').select('id')
    assert.equal(data?.length ?? 0, 0)

    const pool = new Pool({ connectionString: process.env.DATABASE_URL })
    try {
      const pub = await pool.query(
        "SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'participant_locations'"
      )
      assert.equal(pub.rows.length, 1)
    } finally {
      await pool.end()
    }
  })
})
