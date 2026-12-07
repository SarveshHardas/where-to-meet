'use client'

import { useState, useTransition } from 'react'
import { logoutAction, updateProfileAction } from '@/app/actions/auth'
import type { SessionUser } from '@/lib/auth'

export function ProfileForm({ user }: { user: SessionUser }) {
  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [username, setUsername] = useState(user.username ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMessage(null)
    setError(null)
    const formData = new FormData(e.currentTarget)

    startTransition(async () => {
      const res = await updateProfileAction(formData)
      if (!res.ok) {
        setError(res.error)
      } else {
        setMessage('Profile updated.')
      }
    })
  }

  return (
    <div className="space-y-6 border border-border bg-background p-6 sm:p-8">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Account email
          </p>
          <p className="mt-1 truncate font-mono text-sm font-medium text-foreground">
            {user.email ?? '—'}
          </p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-foreground/40"
          >
            Log out
          </button>
        </form>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label
            htmlFor="profile_full_name"
            className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
          >
            Display name
          </label>
          <input
            id="profile_full_name"
            name="full_name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-2 w-full border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
          />
        </div>

        <div>
          <label
            htmlFor="profile_username"
            className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
          >
            Username
          </label>
          <input
            id="profile_username"
            name="username"
            type="text"
            required
            pattern="[a-z0-9_]{3,20}"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-2 w-full border border-border bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-accent"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            role="status"
            className="border border-secondary-accent/40 bg-secondary-accent/10 px-3 py-2 text-xs font-medium text-foreground"
          >
            {message}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  )
}
