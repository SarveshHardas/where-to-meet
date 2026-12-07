import { NextResponse } from 'next/server'
import { createClient } from '@/lib/server'
import { isProfileComplete, sanitizeRedirectPath } from '@/lib/auth'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const safeNext = sanitizeRedirectPath(searchParams.get('next'))

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (!error && data.user) {
      const { data: profile } = await supabase
        .from('profiles')
        .upsert(
          {
            id: data.user.id,
            email: data.user.email ?? null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('full_name, username')
        .single<{ full_name: string | null; username: string | null }>()

      const destination = isProfileComplete(profile) ? safeNext : '/onboarding'
      return NextResponse.redirect(`${origin}${destination}`)
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`)
}
