import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { Pool } from 'pg'
import { sanitizeRedirectPath } from '@/lib/auth'
import { getPublicEnv } from '@/lib/env'

describe('Auth Redirects, Password Auth & Realtime Publication', () => {
  it('sanitizes post-login redirect paths and defaults to /dashboard', () => {
    assert.equal(sanitizeRedirectPath(undefined), '/dashboard')
    assert.equal(sanitizeRedirectPath(null), '/dashboard')
    assert.equal(sanitizeRedirectPath('//evil.com'), '/dashboard')
    assert.equal(sanitizeRedirectPath('https://evil.com'), '/dashboard')
    assert.equal(
      sanitizeRedirectPath('/rooms/invite?token=abc1234567890123'),
      '/rooms/invite?token=abc1234567890123'
    )
  })

  it('rejects invalid password credentials via Supabase Auth', async () => {
    const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } =
      getPublicEnv()
    const sb = createClient(
      NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false } }
    )

    const { data, error } = await sb.auth.signInWithPassword({
      email: 'nonexistent-wtm-test@example.com',
      password: 'WrongPassword123!',
    })
    assert.equal(data.user, null)
    assert.ok(error)
  })

  it('has rooms and room_members enabled in supabase_realtime with replica identity full', async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL })
    try {
      const pub = await pool.query(
        "SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename IN ('rooms', 'room_members') ORDER BY tablename"
      )
      assert.deepEqual(
        pub.rows.map((r) => r.tablename),
        ['room_members', 'rooms']
      )

      const rep = await pool.query(
        "SELECT relreplident FROM pg_class WHERE oid = 'public.room_members'::regclass"
      )
      assert.equal(rep.rows[0]?.relreplident, 'f')
    } finally {
      await pool.end()
    }
  })
})
