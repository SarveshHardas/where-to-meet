import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { completeOnboardingAction } from '@/app/actions/auth'

export default async function OnboardingPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  if (user.full_name && user.username) redirect('/')

  async function onSubmit(formData: FormData) {
    'use server'
    await completeOnboardingAction(formData)
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-sm space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
            WhereToMeet
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            Set up your profile
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Enter your full name and username. You can add an optional email later in Profile.
          </p>
        </div>

        <form
          action={onSubmit}
          className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <label
              htmlFor="full_name"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Full name
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              required
              autoFocus
              defaultValue={user.full_name ?? ''}
              placeholder="Your full name"
              className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="username"
              className="block text-sm font-medium text-zinc-700 dark:text-zinc-300"
            >
              Username
            </label>
            <input
              id="username"
              name="username"
              type="text"
              required
              pattern="[a-z0-9_]{3,20}"
              defaultValue={user.username ?? ''}
              placeholder="your_username"
              className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
            />
            <p className="mt-1 text-xs text-zinc-500">
              3–20 lowercase letters, numbers, or underscores.
            </p>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Continue
          </button>
        </form>
      </div>
    </main>
  )
}