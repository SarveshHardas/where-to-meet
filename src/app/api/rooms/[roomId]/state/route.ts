import { NextRequest, NextResponse } from 'next/server'
import { getSessionUserId } from '@/lib/auth'
import { getAuthorizedRoomLocations } from '@/lib/locations/service'
import { getAuthorizedRoom } from '@/lib/rooms/service'
import { getPersistedRoomState } from '@/lib/rooms/state'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ roomId: string }> }
) {
  const userId = await getSessionUserId()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { roomId } = await context.params
  const [room, locations, roomState] = await Promise.all([
    getAuthorizedRoom(roomId, userId),
    getAuthorizedRoomLocations(roomId, userId),
    getPersistedRoomState(roomId),
  ])

  if (!room) {
    return NextResponse.json({ error: 'Room not found.' }, { status: 404 })
  }

  return NextResponse.json(
    {
      room,
      locations: locations ?? [],
      roomState,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  )
}
