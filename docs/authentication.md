# Authentication Documentation

## Overview

Rhino Origin uses Supabase email/password authentication through `@rhino-automotive-glass/auth-ui` (0.10.2+), the package shared by every Rhino app (source: `../rhino-auth-ui`; integration standard in its `skills/rhino-auth-ui/SKILL.md`). The login screens, the email-link callback and the proxy's session refresh and redirects all come from the package. Do not copy that logic back into the app.

Each auth page renders only the package's screen. All login text, Supabase errors included, is Spanish and comes from the package (since 0.9.0, 2026-12-11), so every Rhino app shows the same screen: add no headings, links or notices around a screen.

All the Rhino apps share one Supabase project, so they share one Site URL, one Redirect URL allowlist and one set of email templates. Authorization (roles, `RoleContext`) stays in this app; self-signed-up users have no role until an admin assigns one in Rhino Access.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Browser                                  │
├─────────────────────────────────────────────────────────────────┤
│  1. User visits any page                                        │
│  2. proxy.ts refreshes the session (createAuthProxy)            │
│  3. No session → /login; signed in on /login, /signup or        │
│     /forgot-password → /                                         │
│  4. /auth/* and /reset-password are open either way             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Supabase Auth                               │
│  - Manages user sessions                                         │
│  - Stores session in HTTP-only cookies                          │
│  - Sends email links to {{ .RedirectTo }}?token_hash=…&type=…    │
└─────────────────────────────────────────────────────────────────┘
```

## File Structure

```
src/
├── proxy.ts                   # createAuthProxy (session refresh + redirects)
└── app/
    ├── lib/
    │   ├── supabase/
    │   │   ├── client.ts      # Browser-side Supabase client
    │   │   └── server.ts      # Server-side Supabase client
    │   └── auth/
    │       ├── actions.ts     # Server action: signOut
    │       └── constants.ts   # SIGNUP_ENABLED, MIN_PASSWORD_LENGTH
    ├── auth/
    │   └── callback/
    │       └── route.ts       # createAuthCallbackHandler (every email link)
    ├── account/
    │   └── password/
    │       └── page.tsx       # ChangePasswordForm (signed in)
    └── (auth)/
        ├── layout.tsx         # AuthLayout, once for every auth page
        ├── login/page.tsx     # LoginScreen (includes AuthCallbackError)
        ├── signup/page.tsx    # SignupScreen (404 when SIGNUP_ENABLED is false)
        ├── forgot-password/page.tsx  # ForgotPasswordScreen
        └── reset-password/page.tsx   # ResetPasswordScreen (recovery and invite links)
```

## Configuration

### Environment Variables

Create `.env.local` with your Supabase credentials:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGc...your-anon-key
NPM_TOKEN=<GitHub token with read:packages>   # for npm install, see .npmrc
```

`app/globals.css` must keep `@import "@rhino-automotive-glass/auth-ui/styles.css";` right after Tailwind, or the forms render unstyled.

### Supabase Dashboard (shared project: read, do not edit)

- **Redirect URLs** must list `https://rhino-origin.vercel.app/auth/callback` and `http://localhost:3000/**`. An unlisted `redirectTo` is silently replaced by the Site URL, which belongs to another Rhino app.
- **Email templates** link to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=<type>`, so the `redirectTo` an app sends must carry no query string. Never pass `resetPath` to `ForgotPasswordForm`: it adds `?next=…` and breaks the recovery link.

## How It Works

### 1. Proxy (`src/proxy.ts`)

```typescript
export const proxy = createAuthProxy({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
})
```

It refreshes the session cookies on every matched request, sends signed-out users to `/login`, and sends signed-in users away from `/login`, `/signup` and `/forgot-password`. `/auth/*` and `/reset-password` stay reachable either way, because email links arrive without a session. The matcher (in the app, read statically by Next.js) skips static files and images so the login background loads signed out.

### 2. Email links (`src/app/auth/callback/route.ts`)

```typescript
export const GET = createAuthCallbackHandler({ createClient })
```

`SignupScreen` and `ForgotPasswordScreen` get no `redirectTo`: the package default is `${origin}/auth/callback`. The handler verifies `token_hash` links and PKCE `code` links, sends `type=recovery` and `type=invite` to `/reset-password` and everything else to `/`, and only follows same-origin `next` paths. Failures go to `/login?error=<code>`, where `<AuthCallbackError />` shows a fixed message for the code and never the raw value.

### 3. Sign-in and sign-out

`LoginScreen` signs in from the browser and does a full-page navigation to `/`, so the proxy sees the new cookies. On "Email not confirmed" it offers "Reenviar correo de confirmación". Sign-out stays a server action:

```typescript
export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
  redirect('/login')
}
```

### 4. Change password (`/account/password`)

Linked as "Cambiar contraseña" in the header menu. `ChangePasswordForm` first checks the current password with a sign-in, because Supabase skips its own "require current password" check for sessions that started from an email link.

### 5. Supabase Clients

**Browser Client** (`client.ts`) - For client components:
```typescript
import { createBrowserClient } from '@supabase/ssr'
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

**Server Client** (`server.ts`) - For server components and API routes:
```typescript
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(/* ... cookie handlers ... */)
}
```

## Users without a role

Signup is open on every Rhino app (they share one Supabase project), and new accounts start with no role until an admin assigns one in Rhino Access. "Signed in" therefore never means "allowed":

- **Database:** `origin_sheets` SELECT needs `current_user_hierarchy_level() >= 10` (viewer and above). Editors (60) insert, update and delete their own sheets; admins (80) update and delete any sheet; QA (50–59) may only verify. The read rule came from the shared migration 018 (2026-09-19); see `supabase/migrations/20260919154731_018_no_role_no_access_origin_sheets.sql`.
- **Sheet integrity:** the `guard_origin_sheet_write` trigger keeps `user_id` fixed, sets `metadata.creadoPor` to the inserting user's email and keeps it, and lets only QA and admins set `metadata.verificadoPor` (always to their own email, in an update that changes nothing else). Any other edit clears the verification. See `supabase/migrations/20261216064205_origin_sheets_update_and_verify_guard.sql`.
- **UI:** `RoleContext` sets `noRole` when the `user_roles` lookup succeeds with no row, and `/` and `/hojas-origen` then show `NoRoleNotice` instead of the app. If the lookup itself fails, the UI stays permissive and RLS decides.
- **API:** `/api/upload`, `/api/upload/complete` and `DELETE /api/upload/[id]` require level 60 (`getHierarchyLevel` in `src/app/lib/auth/hierarchy.ts`), so accounts without a role get no Vercel Blob upload tokens and delete no files.

## Design file ownership

Design files are public Vercel Blob objects under their uploader's prefix, `diseno/<user id>/<file name>-<random suffix>` (`src/lib/upload/paths.ts`):

- `/api/upload` issues upload tokens only for the caller's own prefix, with `addRandomSuffix`, so URLs cannot be guessed and same-named files do not collide.
- `/api/upload/complete` records a file only if its pathname is under the caller's prefix, and takes the URL, size and content type from the Blob store (`head`), not from the request.
- `diseno_files` INSERT and DELETE need level 60; the `diseno_files_blob_pathname_owner_prefix` check makes every new row's pathname sit under its `user_id` (`supabase/migrations/20261216063703_diseno_files_owner_prefix.sql`).
- A sheet's files are the ones in its `data.Diseno.archivos`. The design step shows only those (the sheet being edited, or this draft's uploads), never the user's other uploads.
- `DELETE /api/upload/[id]` keeps any file a saved sheet links to (row and blob), so removing a file from the sheet being edited does not break that or any other sheet. Otherwise it deletes the row first, then the blob by pathname, and only when the pathname is under the row's uploader prefix. Rows from before the prefix (blobs at the store root) and orphaned rows lose only their row; their blobs stay.

## Cross-Origin API Calls

Rhino Origin calls external APIs (e.g., rhino-product-code-description) using Bearer token authentication.

### How It Works

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│  Rhino Origin   │         │  Origin API     │         │  External API   │
│  (Browser)      │         │  (Proxy)        │         │  (Target)       │
└────────┬────────┘         └────────┬────────┘         └────────┬────────┘
         │                           │                           │
         │  1. User searches         │                           │
         │  ───────────────────────► │                           │
         │                           │                           │
         │                           │  2. Get session token     │
         │                           │  ◄──────────────────────  │
         │                           │                           │
         │                           │  3. Call with Bearer token│
         │                           │  ─────────────────────────►
         │                           │  Authorization: Bearer xxx│
         │                           │                           │
         │                           │  4. Validate token        │
         │                           │  ◄─────────────────────── │
         │                           │                           │
         │  5. Return results        │                           │
         │  ◄─────────────────────── │                           │
```

### Example: Product Search API

`src/app/api/products/search/route.ts` forwards the user's access token. It
verifies the token with `getClaims()` first: `getSession()` alone only reads
the cookie, without checking the signature or expiry.

```typescript
const { data: { session } } = await supabase.auth.getSession()
const accessToken = session?.access_token
const { data: verified, error } = accessToken
  ? await supabase.auth.getClaims(accessToken)
  : { data: null, error: null }

if (!accessToken || error || !verified?.claims) {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

const upstream = new URL('https://code.app.rhinoautoglass.mx/api/products/search')
upstream.searchParams.set('q', q)                 // trimmed, at most 100 characters
upstream.searchParams.set('limit', String(limit)) // 1 to 50, default 20

const response = await fetch(upstream, {
  headers: { Authorization: `Bearer ${accessToken}` },
  signal: AbortSignal.timeout(10_000),
})
```

## Security headers

`next.config.ts` sends these with every response:

- `Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'` and `X-Frame-Options: DENY`: no site can show the app in a frame, so no one can overlay it and trick a signed-in user into clicking verify or delete. No Rhino app embeds Origin; if one ever needs to, list its origin in `frame-ancestors`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that turns off camera, microphone and location.
- HSTS comes from Vercel.

## Adding Authentication to New Routes

Every route needs sign-in by default. To make part of the app public, pass `isProtected` to `createAuthProxy` in `src/proxy.ts`:

```typescript
export const proxy = createAuthProxy({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL!,
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  isProtected: (path) => !path.startsWith('/public-route'),
})
```

## Getting Current User

**In Server Components:**
```typescript
import { createClient } from '@/app/lib/supabase/server'

export default async function Page() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return <div>Hello {user?.email}</div>
}
```

**In Client Components:**
```typescript
'use client'
import { createClient } from '@/app/lib/supabase/client'
import { useEffect, useState } from 'react'

export function UserInfo() {
  const [user, setUser] = useState(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data }) => setUser(data.user))
  }, [])

  return <div>Hello {user?.email}</div>
}
```

## Troubleshooting

### "Unauthorized" errors
- Check that `.env.local` has correct Supabase credentials
- Verify the user is logged in
- Check browser cookies for Supabase session

### Redirect loops
- Clear browser cookies
- Check `isProtected` in `src/proxy.ts` for conflicting rules

### Cross-origin API failures
- Verify the external API accepts Bearer tokens
- Check that the access_token is being sent correctly
- Verify the external API's proxy is configured properly
