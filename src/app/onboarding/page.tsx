import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { OnboardingForm } from '@/components/OnboardingForm'
import { ThemeToggle } from '@/components/theme/ThemeToggle'

export default async function OnboardingPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  if (isProfileComplete(user)) redirect('/dashboard')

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
              Onboarding
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight text-foreground">
              Set up your profile
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Choose a display name and username so friends recognize you in
              meeting rooms.
            </p>
          </div>

          <OnboardingForm
            email={user.email}
            defaultFullName={user.full_name ?? ''}
            defaultUsername={user.username ?? ''}
          />
        </div>
      </main>
    </div>
  )
}
