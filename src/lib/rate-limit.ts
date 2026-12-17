import { headers } from 'next/headers'
import { getRedis } from './redis'

export async function getClientIp(): Promise<string> {
  const headerStore = await headers()
  const forwarded = headerStore.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return headerStore.get('x-real-ip')?.trim() || 'unknown'
}

const FIXED_WINDOW_LUA = `
  local current = redis.call("INCR", KEYS[1])
  if current == 1 then
    redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
  end
  local ttl = redis.call("TTL", KEYS[1])
  return {current, ttl}
`

export async function consumeRateLimit(params: {
  key: string
  limit: number
  windowSeconds: number
}): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const { key, limit, windowSeconds } = params

  try {
    const res = (await getRedis().eval(
      FIXED_WINDOW_LUA,
      [key],
      [String(windowSeconds)]
    )) as [number, number]

    const count = Number(res[0] ?? 1)
    const ttl = Math.max(Number(res[1] ?? windowSeconds), 1)
    const allowed = count <= limit

    return {
      allowed,
      remaining: Math.max(limit - count, 0),
      retryAfterSeconds: allowed ? 0 : ttl,
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown Redis error'
    throw new Error(`Rate limit check failed: ${message}`)
  }
}

export async function consumeResendCooldown(params: {
  key: string
  cooldownSeconds: number
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { key, cooldownSeconds } = params

  try {
    const client = getRedis()
    const setResult = await client.set(key, '1', {
      ex: cooldownSeconds,
      nx: true,
    })

    if (setResult === 'OK') {
      return { allowed: true, retryAfterSeconds: 0 }
    }

    const ttl = await client.ttl(key)
    return {
      allowed: false,
      retryAfterSeconds: Math.max(Number(ttl || cooldownSeconds), 1),
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown Redis error'
    throw new Error(`Resend cooldown check failed: ${message}`)
  }
}

export async function checkCooldown(params: {
  key: string
}): Promise<{ active: boolean; retryAfterSeconds: number }> {
  try {
    const ttl = await getRedis().ttl(params.key)
    if (ttl > 0) {
      return { active: true, retryAfterSeconds: ttl }
    }
    return { active: false, retryAfterSeconds: 0 }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown Redis error'
    throw new Error(`Cooldown check failed: ${message}`)
  }
}

export async function setCooldown(params: {
  key: string
  cooldownSeconds: number
}): Promise<void> {
  try {
    await getRedis().set(params.key, '1', { ex: params.cooldownSeconds })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Unknown Redis error'
    throw new Error(`Cooldown set failed: ${message}`)
  }
}
