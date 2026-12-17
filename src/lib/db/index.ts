import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { getDatabaseEnv } from '@/lib/env'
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
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 8_000,
    })
  }
  return globalForDb.pgPool
}

export function getDb() {
  return drizzle(getPool(), { schema })
}
