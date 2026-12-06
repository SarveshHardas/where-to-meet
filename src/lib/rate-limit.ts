// src/lib/rate-limit.ts
import { redis } from './redis'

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
  const res = (await redis.eval(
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
}