import { NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import {
  getAuthorizedRoomLocations,
  upsertParticipantLocation,
  withdrawParticipantLocation,
} from '@/lib/locations/service'

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { roomId } = await context.params
  const locations = await getAuthorizedRoomLocations(roomId, userId)
  if (!locations) {
    return NextResponse.json({ error: 'Room not found' }, { status: 404 })
  }

  return NextResponse.json(
    { locations },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rate = await consumeRateLimit({
      key: `loc_update:user:${userId}`,
      limit: 30,
      windowSeconds: 300,
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many location updates. Please wait a moment.' },
        { status: 429 }
      )
    }
  } catch {
    return NextResponse.json(
      { error: 'Rate limiting is temporarily unavailable.' },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 })
  }

  const { roomId } = await context.params
  const result = await upsertParticipantLocation(roomId, userId, body)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json(
    { location: result.location },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { roomId } = await context.params
  const result = await withdrawParticipantLocation(roomId, userId)
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
