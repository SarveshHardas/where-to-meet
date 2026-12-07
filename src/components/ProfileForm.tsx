'use client'

import { useState, useTransition } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import {
  logoutAction,
  updatePasswordAction,
  updateProfileAction,
} from '@/app/actions/auth'
import type { SessionUser } from '@/lib/auth'

export function ProfileForm({ user }: { user: SessionUser }) {
  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [username, setUsername] = useState(user.username ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const [showPassword, setShowPassword] = useState(false)
  const [pwdMessage, setPwdMessage] = useState<string | null>(null)
  const [pwdError, setPwdError] = useState<string | null>(null)
  const [isPwdPending, startPwdTransition] = useTransition()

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

  function handlePasswordSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPwdMessage(null)
    setPwdError(null)
    const form = e.currentTarget
    const formData = new FormData(form)

    startPwdTransition(async () => {
      const res = await updatePasswordAction(formData)
      if (!res.ok) {
        setPwdError(res.error)
      } else {
        form.reset()
        setPwdMessage('Password saved. You can now sign in with your email and password.')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="space-y-6 rounded-lg border border-border bg-background p-6 sm:p-8">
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
              className="rounded-md border border-border bg-surface px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-foreground/40"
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
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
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
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-accent"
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
            className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* Password setup / update for existing OTP-only and password users */}
      <div className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8">
        <div className="border-b border-border pb-3">
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Password Sign-In
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Set or update your password so you can sign in without waiting for an email OTP.
          </p>
        </div>

        <form onSubmit={handlePasswordSave} className="space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              New password
            </label>
            <div className="relative mt-2">
              <input
                id="new-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                placeholder="Minimum 8 characters"
                className="w-full rounded-md border border-border bg-surface py-2.5 pr-10 pl-3.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-new-password"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              Confirm new password
            </label>
            <input
              id="confirm-new-password"
              name="confirm_password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              placeholder="Re-enter your new password"
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
            />
          </div>

          {pwdError && (
            <p
              role="alert"
              className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
            >
              {pwdError}
            </p>
          )}
          {pwdMessage && (
            <p
              role="status"
              className="border border-secondary-accent/40 bg-secondary-accent/10 px-3 py-2 text-xs font-medium text-foreground"
            >
              {pwdMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isPwdPending}
            className="w-full rounded-md border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPwdPending ? 'Updating password...' : 'Set / Update Password'}
          </button>
        </form>
      </div>
    </div>
  )
}
