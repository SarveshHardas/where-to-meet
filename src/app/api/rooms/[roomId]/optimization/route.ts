import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { calculateRoomOptimization } from '@/lib/locations/optimization/service'

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rate = await consumeRateLimit({
      key: `room_opt:user:${user.id}`,
      limit: 30,
      windowSeconds: 300,
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many optimization requests. Please wait a moment.' },
        { status: 429 }
      )
    }
  } catch {
    return NextResponse.json(
      { error: 'Rate limiting is temporarily unavailable.' },
      { status: 503 }
    )
  }

  const { roomId } = await context.params
  const outcome = await calculateRoomOptimization(roomId, user.id)
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.error },
      { status: outcome.status }
    )
  }

  return NextResponse.json(
    { optimization: outcome.result },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
