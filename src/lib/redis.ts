import { Redis } from '@upstash/redis'
import { getRedisEnv } from '@/lib/env'

let redisClient: Redis | null = null

export function getRedis(): Redis {
  if (!redisClient) {
    const { UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN } = getRedisEnv()
    redisClient = new Redis({
      url: UPSTASH_REDIS_REST_URL,
      token: UPSTASH_REDIS_REST_TOKEN,
    })
  }
  return redisClient
}

// Preserved for existing callers (e.g. src/lib/auth.ts).
export const redis = new Proxy({} as Redis, {
  get(_target, prop, receiver) {
    const client = getRedis()
    const value = Reflect.get(client, prop, receiver)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
