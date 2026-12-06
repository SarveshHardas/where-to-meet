// src/lib/auth.ts
import crypto from 'node:crypto'
import { cookies } from 'next/headers'
import { redis } from './redis'
import { supabaseServer } from './db'
import { consumeRateLimit } from './rate-limit'

const OTP_RATE_LIMIT_SEC = 1200 // 20 minutes
const MAX_OTP_SENDS = 3
const SESSION_COOKIE = 'wtm_session'
const FOURTEEN_DAYS_SEC = 60 * 60 * 24 * 14 // 14 days
const OTP_TTL_SEC = 300
const MAX_OTP_ATTEMPTS = 5

export interface SessionUser {
  id: string
  phone_number: string | null
  full_name: string | null
  username: string | null
  email: string | null
  avatar_url: string | null
}

function sign(payloadB64: string): string {
  return crypto
    .createHmac('sha256', process.env.SESSION_SECRET!)
    .update(payloadB64)
    .digest('base64url')
}

export async function createSession(userId: string): Promise<void> {
  const exp = Date.now() + FOURTEEN_DAYS_SEC * 1000
  const payloadB64 = Buffer.from(JSON.stringify({ uid: userId, exp })).toString(
    'base64url'
  )
  const sig = sign(payloadB64)
  const token = `${payloadB64}.${sig}`

  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: FOURTEEN_DAYS_SEC,
  })
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies()
  const raw = cookieStore.get(SESSION_COOKIE)?.value
  if (!raw) return null

  const [payloadB64, sig] = raw.split('.')
  if (!payloadB64 || !sig) return null

  const expectedSig = sign(payloadB64)
  const sigBuf = Buffer.from(sig)
  const expBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expBuf.length) return null
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null

  let parsed: { uid?: string; exp?: number }
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) {
    return null
  }

  const { data, error } = await supabaseServer
    .from('profiles')
    .select('id, phone_number, full_name, username, email, avatar_url')
    .eq('id', parsed.uid)
    .maybeSingle<SessionUser>()

  if (error) return null
  return data ?? null
}

export async function sendPhoneOtp(
  phoneNumber: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const rate = await consumeRateLimit({
    key: `otp_rate:phone:${phoneNumber}`,
    limit: MAX_OTP_SENDS,
    windowSeconds: OTP_RATE_LIMIT_SEC,
  })

  if (!rate.allowed) {
    const mins = Math.ceil(rate.retryAfterSeconds / 60)
    return {
      ok: false,
      error: `Too many OTP requests. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
    }
  }

  const otp = String(crypto.randomInt(1000, 10000))
  const otpKey = `otp:${phoneNumber}`
  const attemptsKey = `otp_attempts:${phoneNumber}`

  await redis.set(otpKey, otp, { ex: OTP_TTL_SEC })
  await redis.set(attemptsKey, 0, { ex: OTP_TTL_SEC })

  const accountSid = process.env.TWILIO_ACCOUNT_SID
  const authToken = process.env.TWILIO_AUTH_TOKEN
  const fromNumber = process.env.TWILIO_PHONE_NUMBER

  if (!accountSid || !authToken || !fromNumber) {
    return { ok: false, error: 'Twilio SMS credentials are missing in .env.local.' }
  }

  const body = new URLSearchParams({
    To: phoneNumber,
    From: fromNumber,
    Body: `Your WhereToMeet verification code is ${otp}. Valid for 5 minutes.`,
  })

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    }
  )

  if (!res.ok) {
    const errData = (await res.json().catch(() => null)) as { message?: string } | null
    await redis.del(otpKey)
    await redis.del(attemptsKey)
    return {
      ok: false,
      error: errData?.message ?? 'Twilio failed to send SMS.',
    }
  }

  return { ok: true }
}

export async function verifyPhoneOtp(
  phoneNumber: string,
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const otpKey = `otp:${phoneNumber}`
  const attemptsKey = `otp_attempts:${phoneNumber}`

  const attempts = Number((await redis.get<number>(attemptsKey)) ?? 0)
  if (attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      error: 'Too many incorrect attempts. Request a new 4-digit OTP.',
    }
  }

  const storedOtp = await redis.get<string | number>(otpKey)
  if (!storedOtp || String(storedOtp) !== code.trim()) {
    await redis.incr(attemptsKey)
    return { ok: false, error: 'Invalid or expired 4-digit OTP.' }
  }

  await redis.del(otpKey)
  await redis.del(attemptsKey)
  return { ok: true }
}