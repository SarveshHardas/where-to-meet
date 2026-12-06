import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/auth'
import { ProfileForm } from '@/components/ProfileForm'

export default async function ProfilePage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  return (
    <main className="min-h-screen bg-zinc-50 px-4 py-10 dark:bg-zinc-950">
      <div className="mx-auto max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Profile
            </h1>
            <p className="text-sm text-zinc-500">
              Update your details or add an email address.
            </p>
          </div>
          <Link
            href="/"
            className="text-sm font-medium text-zinc-600 underline underline-offset-4 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          >
            Home
          </Link>
        </div>

        <ProfileForm user={user} />
      </div>
    </main>
  )
}