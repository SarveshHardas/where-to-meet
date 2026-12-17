import crypto from 'node:crypto'
import { NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { discoverVenuesForRoom } from '@/lib/locations/venues/service'

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json(
      { error: 'Please sign in to discover venues.', errorCode: 'unauthorized' },
      { status: 401 }
    )
  }

  try {
    const [userRate, globalRps] = await Promise.all([
      consumeRateLimit({
        key: `room_venues:user:${userId}`,
        limit: 20,
        windowSeconds: 300,
      }),
      consumeRateLimit({
        key: 'geoapify:rps',
        limit: 4,
        windowSeconds: 1,
      }),
    ])
    if (!userRate.allowed || !globalRps.allowed) {
      return NextResponse.json(
        {
          error: 'Too many venue discovery requests. Please wait a moment.',
          errorCode: 'rate_limited',
        },
        { status: 429 }
      )
    }
  } catch {
    return NextResponse.json(
      {
        error: 'Rate limiting is temporarily unavailable.',
        errorCode: 'provider_unavailable',
      },
      { status: 503 }
    )
  }

  const { searchParams } = new URL(request.url)
  const category = searchParams.get('category') ?? 'all'
  const { roomId } = await context.params

  const outcome = await discoverVenuesForRoom(roomId, userId, category, {
    signal: request.signal,
    requestId: crypto.randomUUID(),
  })

  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error, errorCode: outcome.errorCode },
      { status: outcome.status }
    )
  }

  return NextResponse.json(
    { venuesResult: outcome.result },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
