import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, KeyRound, Plus } from 'lucide-react'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { AppNavbar } from '@/components/dashboard/AppNavbar'
import { DashboardMapPreview } from '@/components/dashboard/DashboardMapPreview'
import { ROOM_CAPACITY, ROOM_TTL_HOURS } from '@/lib/rooms/constants'

export default async function DashboardPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/dashboard')
  if (!isProfileComplete(user)) redirect('/onboarding')

  return (
    <div className="bg-survey-grid flex min-h-screen flex-col bg-background text-foreground">
      <AppNavbar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-6">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
                Welcome back, {user.full_name}
              </p>
              <h1 className="mt-3 font-heading text-3xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem]">
                Find a fair meeting point for your group.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
                Open a private room and share the 4-digit PIN or invite link, or
                enter a PIN from a friend to coordinate where to meet.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/rooms/create"
                className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create Room
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <Link
                href="/rooms/join"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border bg-surface px-6 py-3.5 text-sm font-medium text-foreground transition-colors hover:border-foreground/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <KeyRound className="h-4 w-4 text-accent" aria-hidden="true" />
                Join Room
              </Link>
            </div>

            <dl className="grid grid-cols-3 gap-4 border-t border-border pt-6">
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Room Limit
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {ROOM_CAPACITY} People
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Lifetime
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  {ROOM_TTL_HOURS} Hours
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  Entry
                </dt>
                <dd className="mt-1 text-sm font-medium text-foreground">
                  PIN or Link
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6">
            <DashboardMapPreview />
          </div>
        </div>
      </main>
    </div>
  )
}
