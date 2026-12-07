import { notFound, redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { getAuthorizedRoom } from '@/lib/rooms/service'
import { RoomWaitingClient } from '@/components/rooms/RoomWaitingClient'
import { AppNavbar } from '@/components/dashboard/AppNavbar'

interface RoomPageProps {
  params: Promise<{ roomId: string }>
}

export default async function RoomPage({ params }: RoomPageProps) {
  const { roomId } = await params
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`)
  if (!isProfileComplete(user)) redirect('/onboarding')

  const room = await getAuthorizedRoom(roomId, user.id)
  if (!room) {
    notFound()
  }

  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background text-foreground">
      <AppNavbar />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <RoomWaitingClient room={room} currentUserId={user.id} />
      </main>
    </div>
  )
}
