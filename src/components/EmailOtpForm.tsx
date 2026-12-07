'use client'

import { useEffect, useState, useTransition } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import {
  requestEmailOtpAction,
  requestPasswordResetAction,
  signInWithPasswordAction,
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
  const [mode, setMode] = useState<'password' | 'otp'>('password')
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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

  function switchMode(nextMode: 'password' | 'otp') {
    setMode(nextMode)
    setOtpStep('email')
    setError(null)
    setStatusMessage(null)
  }

  function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setStatusMessage(null)

    startTransition(async () => {
      const res = await signInWithPasswordAction(email, password, nextPath)
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  function handleForgotPassword() {
    setError(null)
    setStatusMessage(null)
    if (!email.trim()) {
      setError('Enter your email address first to receive a password reset link.')
      return
    }

    startTransition(async () => {
      const res = await requestPasswordResetAction(email)
      if (!res.ok) {
        setError(res.error)
        return
      }
      setStatusMessage(res.message)
    })
  }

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
      setOtpStep('code')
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
    <div className="rounded-lg border border-border bg-background p-6 sm:p-8">
      <div
        role="tablist"
        aria-label="Sign in method"
        className="mb-6 grid grid-cols-2 rounded-md border border-border bg-surface p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'password'}
          onClick={() => switchMode('password')}
          className={
            mode === 'password'
              ? 'rounded-sm bg-background px-3 py-2 text-xs font-medium text-foreground'
              : 'px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground'
          }
        >
          Email &amp; Password
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'otp'}
          onClick={() => switchMode('otp')}
          className={
            mode === 'otp'
              ? 'rounded-sm bg-background px-3 py-2 text-xs font-medium text-foreground'
              : 'px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground'
          }
        >
          Email OTP
        </button>
      </div>

      {mode === 'password' ? (
        <form onSubmit={handlePasswordSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="login-email"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-accent"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
              >
                Password
              </label>
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={isPending}
                className="text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-accent disabled:opacity-50"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative mt-2">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-md border border-border bg-surface py-2.5 pr-10 pl-3.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-accent"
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

          {statusMessage && (
            <p
              role="status"
              className="border border-secondary-accent/40 bg-secondary-accent/10 px-3 py-2 text-xs font-medium text-foreground"
            >
              {statusMessage}
            </p>
          )}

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
            disabled={isPending || !email.trim() || !password}
            className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Signing in...' : 'Continue with Password'}
          </button>

          <p className="text-center text-xs text-muted-foreground">
            New to WhereToMeet?{' '}
            <button
              type="button"
              onClick={() => switchMode('otp')}
              className="font-medium text-foreground underline underline-offset-4 hover:text-accent"
            >
              Register with Email OTP
            </button>
          </p>
        </form>
      ) : otpStep === 'email' ? (
        <form onSubmit={handleSendOtp} className="space-y-5">
          <div>
            <label
              htmlFor="otp-email"
              className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
            >
              Email address
            </label>
            <input
              id="otp-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-accent"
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
            className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Sending code...' : 'Continue with Email OTP'}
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
                setOtpStep('email')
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
              className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-3 text-center font-mono text-xl tracking-[0.45em] text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-accent"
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
            className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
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
