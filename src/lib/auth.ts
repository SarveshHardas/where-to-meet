import { cache } from 'react'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/server'

export interface SessionUser {
  id: string
  email: string | null
  full_name: string | null
  username: string | null
  created_at: string | null
  updated_at: string | null
}

export function isProfileComplete(
  user: Pick<SessionUser, 'full_name' | 'username'> | null | undefined
): boolean {
  return Boolean(user?.full_name?.trim() && user?.username?.trim())
}

export function sanitizeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return '/dashboard'
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  return '/dashboard'
}

export const getSessionUserId = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies()
  const hasAuthCookie = cookieStore
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'))
  if (!hasAuthCookie) {
    return null
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()
  if (error || !data?.claims?.sub) {
    return null
  }
  return data.claims.sub
})

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies()
  const hasAuthCookie = cookieStore
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'))
  if (!hasAuthCookie) {
    return null
  }

  const supabase = await createClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return null
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, username, created_at, updated_at')
    .eq('id', user.id)
    .maybeSingle<SessionUser>()

  if (profileError) {
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: null,
      username: null,
      created_at: null,
      updated_at: null,
    }
  }

  if (!profile) {
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: null,
      username: null,
      created_at: null,
      updated_at: null,
    }
  }

  return {
    ...profile,
    email: profile.email ?? user.email ?? null,
  }
})
