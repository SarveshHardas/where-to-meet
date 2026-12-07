import { NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/auth'
import { getAuthorizedRoom } from '@/lib/rooms/service'

export async function GET(
  _request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const user = await getSessionUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { roomId } = await context.params
  const room = await getAuthorizedRoom(roomId, user.id)
  if (!room) {
    return NextResponse.json({ error: 'Room not found' }, { status: 404 })
  }

  return NextResponse.json(
    { room },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  )
}
