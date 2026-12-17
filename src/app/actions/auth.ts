'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/server'
import {
  getSessionUser,
  isProfileComplete,
  sanitizeRedirectPath,
} from '@/lib/auth'
import {
  checkCooldown,
  consumeRateLimit,
  getClientIp,
  setCooldown,
} from '@/lib/rate-limit'

const OTP_EMAIL_LIMIT = 5
const OTP_IP_LIMIT = 15
const OTP_VERIFY_LIMIT = 10
const PASSWORD_LOGIN_EMAIL_LIMIT = 10
const PASSWORD_LOGIN_IP_LIMIT = 25
const OTP_WINDOW_SEC = 900 // 15 minutes
const RESEND_COOLDOWN_SEC = 60

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254, 'Email address is too long.')

const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit verification code from your email.')

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be 128 characters or fewer.')

const profileFieldsSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(80, 'Display name must be 80 characters or fewer.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_]{3,20}$/,
      'Username must be 3–20 lowercase letters, numbers, or underscores.'
    ),
})

const onboardingSchema = profileFieldsSchema
  .extend({
    password: passwordSchema,
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  })

function mapOtpSendError(error: {
  code?: string
  status?: number
  message?: string
}): { message: string; retryAfterSeconds?: number } {
  const code = error.code ?? ''
  const status = error.status ?? 0

  if (
    status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit'
  ) {
    return {
      message:
        'Too many verification emails requested. Please wait a minute before trying again.',
      retryAfterSeconds: RESEND_COOLDOWN_SEC,
    }
  }
  if (code === 'email_address_not_authorized') {
    return {
      message:
        'Email delivery is restricted by the current email provider configuration. Please contact the administrator.',
    }
  }
  if (code === 'otp_disabled') {
    return {
      message: 'Email verification codes are currently disabled.',
    }
  }
  if (code === 'email_address_invalid') {
    return { message: 'Enter a valid email address.' }
  }
  if (status === 0 || code === 'request_timeout') {
    return {
      message:
        'Unable to reach the authentication service right now. Please check your connection and try again.',
    }
  }
  return {
    message: 'Unable to send verification code right now. Please try again later.',
  }
}

export async function requestEmailOtpAction(emailInput: string) {
  const parsedEmail = emailSchema.safeParse(emailInput)
  if (!parsedEmail.success) {
    return {
      ok: false as const,
      error: parsedEmail.error.issues[0]?.message ?? 'Enter a valid email address.',
    }
  }

  const email = parsedEmail.data

  try {
    const ip = await getClientIp()

    const [ipRate, emailRate, cooldown] = await Promise.all([
      consumeRateLimit({
        key: `otp_req:ip:${ip}`,
        limit: OTP_IP_LIMIT,
        windowSeconds: OTP_WINDOW_SEC,
      }),
      consumeRateLimit({
        key: `otp_req:email:${email}`,
        limit: OTP_EMAIL_LIMIT,
        windowSeconds: OTP_WINDOW_SEC,
      }),
      checkCooldown({
        key: `otp_cooldown:email:${email}`,
      }),
    ])

    if (!ipRate.allowed) {
      const mins = Math.ceil(ipRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many requests from this network. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    if (!emailRate.allowed) {
      const mins = Math.ceil(emailRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many OTP requests for this email. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    if (cooldown.active) {
      return {
        ok: false as const,
        error: `Please wait ${cooldown.retryAfterSeconds}s before requesting another code.`,
        retryAfterSeconds: cooldown.retryAfterSeconds,
      }
    }
  } catch {
    return {
      ok: false as const,
      error:
        'Authentication rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  })

  if (error) {
    console.error(
      JSON.stringify({
        event: 'auth_otp_send_failed',
        code: (error as { code?: string }).code ?? null,
        status: error.status ?? null,
        message: error.message,
      })
    )
    const mapped = mapOtpSendError({
      code: (error as { code?: string }).code,
      status: error.status,
      message: error.message,
    })
    return {
      ok: false as const,
      error: mapped.message,
      ...(mapped.retryAfterSeconds
        ? { retryAfterSeconds: mapped.retryAfterSeconds }
        : {}),
    }
  }

  // Only start the resend cooldown after Supabase confirms the OTP request succeeded
  await setCooldown({
    key: `otp_cooldown:email:${email}`,
    cooldownSeconds: RESEND_COOLDOWN_SEC,
  }).catch(() => undefined)

  return {
    ok: true as const,
    email,
    cooldownSeconds: RESEND_COOLDOWN_SEC,
  }
}

export async function verifyEmailOtpAction(
  emailInput: string,
  otpInput: string,
  nextInput?: string
) {
  const parsedEmail = emailSchema.safeParse(emailInput)
  if (!parsedEmail.success) {
    return { ok: false as const, error: 'Invalid email address.' }
  }

  const parsedOtp = otpSchema.safeParse(otpInput)
  if (!parsedOtp.success) {
    return {
      ok: false as const,
      error: parsedOtp.error.issues[0]?.message ?? 'Enter a valid 6-digit code.',
    }
  }

  const email = parsedEmail.data
  const token = parsedOtp.data

  try {
    const verifyRate = await consumeRateLimit({
      key: `otp_verify:email:${email}`,
      limit: OTP_VERIFY_LIMIT,
      windowSeconds: OTP_WINDOW_SEC,
    })
    if (!verifyRate.allowed) {
      const mins = Math.ceil(verifyRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many verification attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }
  } catch {
    return {
      ok: false as const,
      error:
        'Authentication rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email',
  })

  if (error || !data.user) {
    return {
      ok: false as const,
      error: 'Invalid or expired verification code. Request a new code and try again.',
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: data.user.id,
        email: data.user.email ?? email,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('id, full_name, username')
    .single<{ id: string; full_name: string | null; username: string | null }>()

  if (profileError || !profile) {
    return {
      ok: false as const,
      error: 'Signed in, but failed to load your profile. Please try again.',
    }
  }

  if (!isProfileComplete(profile)) {
    redirect('/onboarding')
  }

  redirect(sanitizeRedirectPath(nextInput))
}

export async function signInWithPasswordAction(
  emailInput: string,
  passwordInput: string,
  nextInput?: string
) {
  const parsedEmail = emailSchema.safeParse(emailInput)
  if (!parsedEmail.success) {
    return {
      ok: false as const,
      error: parsedEmail.error.issues[0]?.message ?? 'Enter a valid email address.',
    }
  }

  if (!passwordInput || passwordInput.length > 128) {
    return { ok: false as const, error: 'Enter your password.' }
  }

  const email = parsedEmail.data

  try {
    const ip = await getClientIp()

    const [ipRate, emailRate] = await Promise.all([
      consumeRateLimit({
        key: `pwd_login:ip:${ip}`,
        limit: PASSWORD_LOGIN_IP_LIMIT,
        windowSeconds: OTP_WINDOW_SEC,
      }),
      consumeRateLimit({
        key: `pwd_login:email:${email}`,
        limit: PASSWORD_LOGIN_EMAIL_LIMIT,
        windowSeconds: OTP_WINDOW_SEC,
      }),
    ])
    if (!ipRate.allowed) {
      const mins = Math.ceil(ipRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many sign-in attempts from this network. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    if (!emailRate.allowed) {
      const mins = Math.ceil(emailRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many failed sign-in attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }
  } catch {
    return {
      ok: false as const,
      error:
        'Authentication rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: passwordInput,
  })

  if (error || !data.user) {
    return {
      ok: false as const,
      error: 'Invalid email or password. If you only used OTP before, sign in with Email OTP.',
    }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .upsert(
      {
        id: data.user.id,
        email: data.user.email ?? email,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select('id, full_name, username')
    .single<{ id: string; full_name: string | null; username: string | null }>()

  if (!isProfileComplete(profile)) {
    redirect('/onboarding')
  }

  redirect(sanitizeRedirectPath(nextInput))
}

export async function requestPasswordResetAction(emailInput: string) {
  const parsedEmail = emailSchema.safeParse(emailInput)
  if (!parsedEmail.success) {
    return {
      ok: false as const,
      error: parsedEmail.error.issues[0]?.message ?? 'Enter a valid email address.',
    }
  }

  const email = parsedEmail.data

  try {
    const ip = await getClientIp()
    const [ipRate, cooldown] = await Promise.all([
      consumeRateLimit({
        key: `pwd_reset:ip:${ip}`,
        limit: OTP_IP_LIMIT,
        windowSeconds: OTP_WINDOW_SEC,
      }),
      checkCooldown({
        key: `pwd_reset:cooldown:${email}`,
      }),
    ])
    if (!ipRate.allowed || cooldown.active) {
      return {
        ok: false as const,
        error: 'Please wait before requesting another password reset email.',
      }
    }
  } catch {
    return {
      ok: false as const,
      error:
        'Authentication rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const headerStore = await headers()
  const origin =
    headerStore.get('origin') ??
    `${headerStore.get('x-forwarded-proto') ?? 'http'}://${headerStore.get('host') ?? 'localhost:3000'}`

  const supabase = await createClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/profile`,
  })

  if (error) {
    console.error(
      JSON.stringify({
        event: 'auth_password_reset_failed',
        code: (error as { code?: string }).code ?? null,
        status: error.status ?? null,
        message: error.message,
      })
    )
    return {
      ok: false as const,
      error: mapOtpSendError({
        code: (error as { code?: string }).code,
        status: error.status,
        message: error.message,
      }).message,
    }
  }

  await setCooldown({
    key: `pwd_reset:cooldown:${email}`,
    cooldownSeconds: RESEND_COOLDOWN_SEC,
  }).catch(() => undefined)

  return {
    ok: true as const,
    message:
      'If an account exists for that email, a password reset link has been sent.',
  }
}

export async function completeOnboardingAction(formData: FormData) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const parsed = onboardingSchema.safeParse({
    full_name: formData.get('full_name'),
    username: formData.get('username'),
    password: formData.get('password'),
    confirm_password: formData.get('confirm_password'),
  })

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'Invalid onboarding details.',
    }
  }

  const supabase = await createClient()

  // Set password in Supabase Auth first so profile completion only occurs if both succeed
  const { error: passwordError } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (passwordError) {
    return {
      ok: false as const,
      error:
        passwordError.message ||
        'Could not set your password. Please choose a stronger password and try again.',
    }
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .upsert(
      {
        id: user.id,
        email: user.email,
        full_name: parsed.data.full_name,
        username: parsed.data.username,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )

  if (profileError) {
    if (profileError.code === '23505') {
      return {
        ok: false as const,
        error: 'That username is already taken. Try another one.',
      }
    }
    return {
      ok: false as const,
      error: 'Could not save your profile. Please try again.',
    }
  }

  revalidatePath('/')
  revalidatePath('/dashboard')
  revalidatePath('/profile')
  redirect('/dashboard')
}

export async function updateProfileAction(formData: FormData) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const parsed = profileFieldsSchema.safeParse({
    full_name: formData.get('full_name'),
    username: formData.get('username'),
  })

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'Invalid profile details.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: parsed.data.full_name,
      username: parsed.data.username,
      updated_at: new Date().toISOString(),
    })
    .eq('id', user.id)

  if (error) {
    if (error.code === '23505') {
      return {
        ok: false as const,
        error: 'That username is already in use.',
      }
    }
    return {
      ok: false as const,
      error: 'Failed to update profile.',
    }
  }

  revalidatePath('/profile')
  revalidatePath('/')
  return { ok: true as const }
}

const updatePasswordSchema = z
  .object({
    password: passwordSchema,
    confirm_password: z.string(),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  })

export async function updatePasswordAction(formData: FormData) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const parsed = updatePasswordSchema.safeParse({
    password: formData.get('password'),
    confirm_password: formData.get('confirm_password'),
  })

  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues[0]?.message ?? 'Invalid password.',
    }
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (error) {
    return {
      ok: false as const,
      error: error.message || 'Could not update password. Please try again.',
    }
  }

  return { ok: true as const }
}

export async function logoutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/')
  redirect('/login')
}
