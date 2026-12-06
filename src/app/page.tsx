import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'

export default async function HomePage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  if (!user.full_name || !user.username) redirect('/onboarding')

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 dark:bg-zinc-950">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="flex items-center justify-between border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              WhereToMeet
            </h1>
            <p className="text-sm text-zinc-500">
              {user.full_name} (@{user.username})
            </p>
          </div>
          <Link
            href="/profile"
            className="rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Profile
          </Link>
        </header>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
            Session &amp; database ready
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Authenticated via 14-day cookie and synced with your Supabase{' '}
            <code className="font-mono text-xs">public.profiles</code> table. Next up:
            meeting rooms and PostGIS midpoint queries.
          </p>
        </section>
      </div>
    </main>
  )
}