// Session refresh and page redirects come from @rhino-automotive-glass/auth-ui.
// Guest-only pages (/login, /signup, /forgot-password) send signed-in users to
// /; /auth/* is open; /reset-password is open signed out and, signed in, only
// right after a recovery or invite link; everything else needs sign-in.
import { createAuthProxy } from '@rhino-automotive-glass/auth-ui/server'

export const proxy = createAuthProxy({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
})

export const config = {
  // Static images excluded: the AuthLayout background must load signed out.
  // _vercel excluded: Vercel Web Analytics loads /_vercel/insights/script.js.
  matcher: [
    '/((?!_next/static|_next/image|_vercel|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)',
  ],
}
