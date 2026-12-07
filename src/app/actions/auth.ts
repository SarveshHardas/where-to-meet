'use server'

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
  consumeRateLimit,
  consumeResendCooldown,
  getClientIp,
} from '@/lib/rate-limit'

const OTP_EMAIL_LIMIT = 5
const OTP_IP_LIMIT = 15
const OTP_VERIFY_LIMIT = 10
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

const profileSchema = z.object({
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

    const ipRate = await consumeRateLimit({
      key: `otp_req:ip:${ip}`,
      limit: OTP_IP_LIMIT,
      windowSeconds: OTP_WINDOW_SEC,
    })
    if (!ipRate.allowed) {
      const mins = Math.ceil(ipRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many requests from this network. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    const emailRate = await consumeRateLimit({
      key: `otp_req:email:${email}`,
      limit: OTP_EMAIL_LIMIT,
      windowSeconds: OTP_WINDOW_SEC,
    })
    if (!emailRate.allowed) {
      const mins = Math.ceil(emailRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many OTP requests for this email. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    const cooldown = await consumeResendCooldown({
      key: `otp_cooldown:email:${email}`,
      cooldownSeconds: RESEND_COOLDOWN_SEC,
    })
    if (!cooldown.allowed) {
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
    return {
      ok: false as const,
      error: 'Unable to send verification code right now. Please try again.',
    }
  }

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

export async function completeOnboardingAction(formData: FormData) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const parsed = profileSchema.safeParse({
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

  if (error) {
    if (error.code === '23505') {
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
  revalidatePath('/profile')
  redirect('/profile')
}

export async function updateProfileAction(formData: FormData) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const parsed = profileSchema.safeParse({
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

export async function logoutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/')
  redirect('/login')
}
