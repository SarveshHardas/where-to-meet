import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { consumeRateLimit, getClientIp } from '@/lib/rate-limit'
import { joinRoomByInviteToken } from '@/lib/rooms/service'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

interface InvitePageProps {
  searchParams: Promise<{ token?: string }>
}

export default async function InvitePage({ searchParams }: InvitePageProps) {
  const { token } = await searchParams
  const safeToken = typeof token === 'string' ? token.trim() : ''

  const returnPath = safeToken
    ? `/rooms/invite?token=${encodeURIComponent(safeToken)}`
    : '/rooms/join'

  const user = await getSessionUser()
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(returnPath)}`)
  }
  if (!isProfileComplete(user)) {
    redirect('/onboarding')
  }

  let errorMessage = 'This invitation link is invalid or missing.'

  if (safeToken) {
    try {
      const ip = await getClientIp()
      const ipRate = await consumeRateLimit({
        key: `room_join_invite:ip:${ip}`,
        limit: 30,
        windowSeconds: 900,
      })
      const userRate = await consumeRateLimit({
        key: `room_join_invite:user:${user.id}`,
        limit: 20,
        windowSeconds: 900,
      })

      if (!ipRate.allowed || !userRate.allowed) {
        errorMessage =
          'Too many invitation join attempts. Please try again in a few minutes.'
      } else {
        const result = await joinRoomByInviteToken(user.id, safeToken)
        if (result.ok) {
          redirect(`/rooms/${result.roomId}`)
        }
        errorMessage = result.error
      }
    } catch (err) {
      if (
        err &&
        typeof err === 'object' &&
        'digest' in err &&
        String((err as { digest?: string }).digest).startsWith('NEXT_REDIRECT')
      ) {
        throw err
      }
      errorMessage =
        'Unable to verify this invitation right now. Please try again shortly.'
    }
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
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md space-y-6 rounded-lg border border-border bg-background p-6 sm:p-8">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-destructive">
              Invitation Unavailable
            </p>
            <h1 className="mt-2 font-heading text-2xl font-semibold tracking-tight text-foreground">
              Could not join room
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{errorMessage}</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/rooms/join"
              className="flex-1 rounded-md bg-primary px-4 py-2.5 text-center text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              Join by PIN
            </Link>
            <Link
              href="/rooms/create"
              className="flex-1 rounded-md border border-border bg-surface px-4 py-2.5 text-center text-sm font-medium text-foreground transition-colors hover:border-foreground/40"
            >
              Create Room
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
