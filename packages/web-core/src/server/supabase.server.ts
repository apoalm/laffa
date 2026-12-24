import { type LaffaClient, toAppError } from '@laffa/api'
import type { Database } from '@laffa/shared'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { deleteCookie, getCookies, setCookie, setResponseHeader } from '@tanstack/react-start/server'

import { authCookie, type SupabaseConfig } from '../lib/supabase-config'

/**
 * A fetch that ends with the signal. The running request fails, and one started later never settles:
 * auth-js retries a failed token refresh for 30 seconds, and it would sign the visitor out if we
 * answered with an error it takes as final.
 */
const fetchUntil =
  (signal: AbortSignal): typeof fetch =>
  (input, init) => {
    if (signal.aborted) return new Promise(() => {})
    return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal })
  }

/** Reads what everyone may read. It has no session, so it never waits for a token refresh. */
export function createPublicClient(config: SupabaseConfig, signal: AbortSignal): LaffaClient {
  return createClient<Database>(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: fetchUntil(signal) },
  })
}

/** Belongs to the current request, because it reads the visitor's cookies. Never share it. */
export function createRequestClient(config: SupabaseConfig, signal: AbortSignal): LaffaClient {
  return createServerClient<Database>(config.url, config.publishableKey, {
    global: { fetch: fetchUntil(signal) },
    cookieOptions: authCookie(config),
    cookies: {
      getAll: () => Object.entries(getCookies()).map(([name, value]) => ({ name, value })),
      setAll(cookies, headers) {
        // Only removals: auth-js gives a session up after any 4xx, also after a rate limit or a page of a
        // firewall. readBootstrap deletes a session that Supabase really refused.
        if (cookies.every(({ value }) => !value)) return
        for (const { name, value, options } of cookies) setCookie(name, value, options)
        // They keep a response that sets a session out of shared caches.
        for (const [name, value] of Object.entries(headers)) setResponseHeader(name, value)
      },
    },
  })
}

/** Without asking the server, which has already refused this session. A long one is stored in parts. */
export function deleteSession({ cookieName }: SupabaseConfig) {
  for (const name of Object.keys(getCookies())) {
    if (name === cookieName || name.startsWith(`${cookieName}.`)) deleteCookie(name, { path: '/' })
  }
}

/** The id from a verified token, or null for a guest. */
export async function getUserId(client: LaffaClient): Promise<string | null> {
  const { data, error } = await client.auth.getClaims()
  if (error) throw toAppError(error)
  return data?.claims.sub ?? null
}
