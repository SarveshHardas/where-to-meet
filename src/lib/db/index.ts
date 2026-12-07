import { createClient } from '@supabase/supabase-js'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { getDatabaseEnv, getPublicEnv } from '@/lib/env'
import * as schema from './schema'

const globalForDb = globalThis as unknown as {
  pgPool?: Pool
}

function getPool(): Pool {
  if (!globalForDb.pgPool) {
    const { DATABASE_URL } = getDatabaseEnv()
    globalForDb.pgPool = new Pool({
      connectionString: DATABASE_URL,
      max: 10,
    })
  }
  return globalForDb.pgPool
}

export function getDb() {
  return drizzle(getPool(), { schema })
}

const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } =
  getPublicEnv()

// Preserved for existing auth/profile server actions until Stage 2 migration.
export const supabaseServer = createClient(
  NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  }
)
