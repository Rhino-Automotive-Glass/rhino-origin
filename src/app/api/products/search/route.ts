import { createClient } from '@/app/lib/supabase/server'
import { NextResponse } from 'next/server'

const EXTERNAL_API_URL = 'https://code.app.rhinoautoglass.mx/api/products/search'
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_QUERY_LENGTH = 100

export async function GET(request: Request) {
  const supabase = await createClient()

  // getSession() only reads the cookie; getClaims() verifies the token's
  // signature and expiry, so a forged or expired cookie gets a 401 here
  // instead of being forwarded.
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const accessToken = session?.access_token
  const { data: verified, error: claimsError } = accessToken
    ? await supabase.auth.getClaims(accessToken)
    : { data: null, error: null }

  if (!accessToken || claimsError || !verified?.claims) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const q = (searchParams.get('q') ?? '').trim()

  if (q.length === 0) {
    return NextResponse.json(
      { error: 'Query parameter "q" is required' },
      { status: 400 }
    )
  }
  if (q.length > MAX_QUERY_LENGTH) {
    return NextResponse.json(
      { error: `Query parameter "q" is longer than ${MAX_QUERY_LENGTH} characters` },
      { status: 400 }
    )
  }

  // A whole number from 1 to MAX_LIMIT; anything else gets the default.
  const requested = Number(searchParams.get('limit'))
  const limit = Number.isInteger(requested) && requested > 0
    ? Math.min(requested, MAX_LIMIT)
    : DEFAULT_LIMIT

  const upstream = new URL(EXTERNAL_API_URL)
  upstream.searchParams.set('q', q)
  upstream.searchParams.set('limit', String(limit))

  try {
    const response = await fetch(upstream, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('External API error:', response.status, errorText)
      return NextResponse.json(
        { error: 'Failed to fetch products' },
        // The caller's own problem (e.g. 401) passes through; an upstream
        // failure is a bad gateway here.
        { status: response.status >= 500 ? 502 : response.status }
      )
    }

    const data = await response.json()
    return NextResponse.json(data)
  } catch (error) {
    console.error('Proxy error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch products' },
      { status: 502 }
    )
  }
}
