import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { getAuthorizedRoomLocations } from '@/lib/locations/service'
import { isClosedRoomForNonHost } from '@/lib/rooms/constants'
import { getAuthorizedRoom } from '@/lib/rooms/service'
import { getPersistedRoomState } from '@/lib/rooms/state'
import { RoomWaitingClient } from '@/components/rooms/RoomWaitingClient'
import { AppNavbar } from '@/components/dashboard/AppNavbar'

export const metadata: Metadata = {
  title: 'Meeting Room — WhereToMeet',
  robots: {
    index: false,
    follow: false,
  },
}

interface RoomPageProps {
  params: Promise<{ roomId: string }>
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { roomId } = await params
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`)
  if (!isProfileComplete(user)) redirect('/onboarding')

  const [room, locations, roomState] = await Promise.all([
    getAuthorizedRoom(roomId, user.id),
    getAuthorizedRoomLocations(roomId, user.id),
    getPersistedRoomState(roomId),
  ])
  if (!room) {
    notFound()
  }

  if (isClosedRoomForNonHost(room)) {
    redirect('/dashboard')
  }

  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background text-foreground">
      <AppNavbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <RoomWaitingClient
          room={room}
          initialLocations={locations ?? []}
          initialRoomState={roomState}
          currentUserId={user.id}
        />
      </main>
    </div>
  )
}
