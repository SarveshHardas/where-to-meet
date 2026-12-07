import { redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { JoinRoomForm } from '@/components/rooms/JoinRoomForm'
import { AppNavbar } from '@/components/dashboard/AppNavbar'

export default async function JoinRoomPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/rooms/join')
  if (!isProfileComplete(user)) redirect('/onboarding')

  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background text-foreground">
      <AppNavbar />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
              Enter Room
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
              Join with a PIN
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter a 4-digit room PIN or open an invitation link from the host.
            </p>
          </div>

          <JoinRoomForm />
        </div>
      </main>
    </div>
  )
}
