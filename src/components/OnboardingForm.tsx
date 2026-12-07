'use client'

import { useState, useTransition } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { completeOnboardingAction } from '@/app/actions/auth'

interface OnboardingFormProps {
  email: string | null
  defaultFullName: string
  defaultUsername: string
}

export function OnboardingForm({
  email,
  defaultFullName,
  defaultUsername,
}: OnboardingFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const formData = new FormData(e.currentTarget)

    startTransition(async () => {
      const res = await completeOnboardingAction(formData)
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8"
    >
      {email && (
        <div className="border-b border-border pb-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Verified email
          </p>
          <p className="mt-1 font-mono text-xs text-foreground">{email}</p>
        </div>
      )}

      <div>
        <label
          htmlFor="full_name"
          className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
        >
          Full name
        </label>
        <input
          id="full_name"
          name="full_name"
          type="text"
          required
          autoFocus
          minLength={2}
          maxLength={80}
          defaultValue={defaultFullName}
          placeholder="Your full name"
          className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
        />
      </div>

      <div>
        <label
          htmlFor="username"
          className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
        >
          Username
        </label>
        <input
          id="username"
          name="username"
          type="text"
          required
          pattern="[a-z0-9_]{3,20}"
          defaultValue={defaultUsername}
          placeholder="your_username"
          className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 font-mono text-sm text-foreground outline-none transition-colors focus:border-accent"
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          3–20 lowercase letters, numbers, or underscores.
        </p>
      </div>

      <div>
        <label
          htmlFor="onboarding-password"
          className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
        >
          Password
        </label>
        <div className="relative mt-2">
          <input
            id="onboarding-password"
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
          htmlFor="onboarding-confirm-password"
          className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
        >
          Confirm password
        </label>
        <input
          id="onboarding-confirm-password"
          name="confirm_password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          placeholder="Re-enter your password"
          className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-accent"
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

      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? 'Completing setup...' : 'Complete Setup'}
      </button>
    </form>
  )
}
