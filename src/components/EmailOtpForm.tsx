'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  requestEmailOtpAction,
  verifyEmailOtpAction,
} from '@/app/actions/auth'

interface EmailOtpFormProps {
  nextPath?: string
  initialError?: string | null
}

export function EmailOtpForm({
  nextPath,
  initialError = null,
}: EmailOtpFormProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState<string | null>(initialError)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  function submitOtpRequest(targetEmail: string) {
    setError(null)
    setStatusMessage(null)

    startTransition(async () => {
      const res = await requestEmailOtpAction(targetEmail)
      if (!res.ok) {
        setError(res.error)
        if ('retryAfterSeconds' in res && res.retryAfterSeconds) {
          setCooldown(res.retryAfterSeconds)
        }
        return
      }

      setEmail(res.email)
      setCooldown(res.cooldownSeconds)
      setStatusMessage(`A 6-digit verification code has been sent to ${res.email}.`)
      setStep('otp')
    })
  }

  function handleSendOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    submitOtpRequest(email)
  }

  function handleVerifyOtp(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setStatusMessage(null)

    startTransition(async () => {
      const res = await verifyEmailOtpAction(email, otp, nextPath)
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  return (
    <div className="border border-border bg-background p-6 sm:p-8">
      {step === 'email' ? (
        <form onSubmit={handleSendOtp} className="space-y-5">
          <div>
            <label
              htmlFor="email"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-2 w-full border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-accent"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              We&apos;ll send a one-time 6-digit code to verify your email.
            </p>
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
            disabled={isPending || !email.trim()}
            className="w-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Sending code...' : 'Send Verification Code'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="flex items-center justify-between border-b border-border pb-3 text-xs">
            <span className="truncate font-mono text-muted-foreground">
              {email}
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('email')
                setOtp('')
                setError(null)
                setStatusMessage(null)
              }}
              className="shrink-0 font-medium text-foreground underline underline-offset-4 hover:text-accent"
            >
              Change email
            </button>
          </div>

          {statusMessage && (
            <p
              role="status"
              className="border border-secondary-accent/40 bg-secondary-accent/10 px-3 py-2 text-xs font-medium text-foreground"
            >
              {statusMessage}
            </p>
          )}

          <div>
            <label
              htmlFor="otp"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              6-digit code
            </label>
            <input
              id="otp"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              value={otp}
              onChange={(e) =>
                setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
              placeholder="000000"
              className="mt-2 w-full border border-border bg-surface px-3.5 py-3 text-center font-mono text-xl tracking-[0.45em] text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-accent"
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
            disabled={isPending || otp.length !== 6}
            className="w-full bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Verifying...' : 'Verify & Continue'}
          </button>

          <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
            <span>Didn&apos;t receive the email?</span>
            <button
              type="button"
              disabled={isPending || cooldown > 0}
              onClick={() => submitOtpRequest(email)}
              className="font-mono font-medium text-foreground underline underline-offset-4 hover:text-accent disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
