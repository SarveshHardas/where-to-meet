import { NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'
import { searchPlaces } from '@/lib/locations/geocoding'

export async function GET(request: Request) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const rate = await consumeRateLimit({
      key: `geocode:user:${userId}`,
      limit: 12,
      windowSeconds: 60,
    })
    if (!rate.allowed) {
      return NextResponse.json(
        { error: 'Too many address searches. Please wait a few seconds.' },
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
  const q = searchParams.get('q') ?? ''

  const result = await searchPlaces(q)
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error },
      { status: result.status }
    )
  }

  return NextResponse.json(
    { results: result.results },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}
