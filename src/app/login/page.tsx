import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  getSessionUser,
  isProfileComplete,
  sanitizeRedirectPath,
} from '@/lib/auth'
import { EmailOtpForm } from '@/components/EmailOtpForm'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const safeNext = sanitizeRedirectPath(params.next)
  const user = await getSessionUser()

  if (user) {
    redirect(isProfileComplete(user) ? safeNext : '/onboarding')
  }

  const initialError =
    params.error === 'auth_callback_failed'
      ? 'Authentication link expired or invalid. Request a new verification code.'
      : null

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
        <div className="w-full max-w-md space-y-6">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
              Authentication
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
              Sign in to WhereToMeet
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Use your email and password, or sign in with a 6-digit email code.
            </p>
          </div>

          <EmailOtpForm nextPath={safeNext} initialError={initialError} />
        </div>
      </main>
    </div>
  )
}
