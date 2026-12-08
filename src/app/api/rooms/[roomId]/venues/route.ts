import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { discoverVenuesForRoom } from '@/lib/locations/venues/service'

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rate = await consumeRateLimit({
      key: `room_venues:user:${user.id}`,
      limit: 20,
      windowSeconds: 300,
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many venue discovery requests. Please wait a moment.' },
        { status: 429 }
      )
    }
  } catch {
    return NextResponse.json(
      { error: 'Rate limiting is temporarily unavailable.' },
      { status: 503 }
    )
  }

  const { searchParams } = new URL(request.url)
  const category = searchParams.get('category') ?? 'all'
  const { roomId } = await context.params

  const outcome = await discoverVenuesForRoom(roomId, user.id, category)
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status }
    )
  }

  return NextResponse.json(
    { venuesResult: outcome.result },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
