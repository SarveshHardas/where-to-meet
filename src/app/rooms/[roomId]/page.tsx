import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { getAuthorizedRoom } from '@/lib/rooms/service'
import { RoomWaitingClient } from '@/components/rooms/RoomWaitingClient'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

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
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="font-heading text-lg font-semibold tracking-tight text-foreground"
          >
            WhereToMeet
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/rooms/create"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              New Room
            </Link>
            <Link
              href="/profile"
              className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Profile
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <RoomWaitingClient room={room} />
      </main>
    </div>
  )
}
