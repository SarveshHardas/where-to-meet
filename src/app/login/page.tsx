import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { PhoneOtpForm } from '@/components/PhoneOtpForm'

export default async function LoginPage() {
  const user = await getSessionUser()
  if (user) {
    redirect(!user.full_name || !user.username ? '/onboarding' : '/')
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            WhereToMeet
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Sign in with phone
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Stays signed in for 14 days unless you log out.
          </p>
        </div>

        <PhoneOtpForm />
      </div>
    </main>
  )
}