import { z } from 'zod'

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url('NEXT_PUBLIC_SUPABASE_URL must be a valid URL'),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(1, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required'),
})

const databaseEnvSchema = z.object({
  DATABASE_URL: z.url('DATABASE_URL must be a valid PostgreSQL connection URL'),
})

const redisEnvSchema = z.object({
  UPSTASH_REDIS_REST_URL: z.url('UPSTASH_REDIS_REST_URL must be a valid URL'),
  UPSTASH_REDIS_REST_TOKEN: z
    .string()
    .min(1, 'UPSTASH_REDIS_REST_TOKEN is required'),
})

const geoapifyEnvSchema = z.object({
  GEOAPIFY_API_KEY: z.string().min(1, 'GEOAPIFY_API_KEY is required'),
})

const serverEnvSchema = databaseEnvSchema.extend(redisEnvSchema.shape)

export type PublicEnv = z.infer<typeof publicEnvSchema>
export type DatabaseEnv = z.infer<typeof databaseEnvSchema>
export type RedisEnv = z.infer<typeof redisEnvSchema>
export type GeoapifyEnv = z.infer<typeof geoapifyEnvSchema>
export type ServerEnv = z.infer<typeof serverEnvSchema>

function formatZodErrors(error: z.ZodError): string {
  return error.issues
    .map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
    .join('\n')
}

function assertServerOnly() {
  if (typeof window !== 'undefined') {
    throw new Error('Server environment variables cannot be accessed in the browser.')
  }
}

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  })

  if (!parsed.success) {
    throw new Error(
      `Invalid or missing public environment variables:\n${formatZodErrors(parsed.error)}`
    )
  }

  return parsed.data
}

export function getDatabaseEnv(): DatabaseEnv {
  assertServerOnly()

  const parsed = databaseEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
  })

  if (!parsed.success) {
    throw new Error(
      `Invalid or missing database environment variables:\n${formatZodErrors(parsed.error)}`
    )
  }

  return parsed.data
}

export function getRedisEnv(): RedisEnv {
  assertServerOnly()

  const parsed = redisEnvSchema.safeParse({
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  })

  if (!parsed.success) {
    throw new Error(
      `Invalid or missing Redis environment variables:\n${formatZodErrors(parsed.error)}`
    )
  }

  return parsed.data
}

export function getGeoapifyEnv(): GeoapifyEnv {
  assertServerOnly()

  const parsed = geoapifyEnvSchema.safeParse({
    GEOAPIFY_API_KEY: process.env.GEOAPIFY_API_KEY,
  })

  if (!parsed.success) {
    throw new Error(
      `Invalid or missing Geoapify environment variables:\n${formatZodErrors(parsed.error)}`
    )
  }

  return parsed.data
}

export function getServerEnv(): ServerEnv {
  assertServerOnly()

  const parsed = serverEnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  })

  if (!parsed.success) {
    throw new Error(
      `Invalid or missing server environment variables:\n${formatZodErrors(parsed.error)}`
    )
  }

  return parsed.data
}
