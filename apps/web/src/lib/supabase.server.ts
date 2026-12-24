import { type LaffaClient, toAppError } from '@laffa/api'
import type { Database } from '@laffa/shared'
import { createServerClient } from '@supabase/ssr'
import { getCookies, setCookie, setResponseHeader } from '@tanstack/react-start/server'

import { readEnv } from '../env'
import { AUTH_COOKIE } from './auth-cookie'

/** Belongs to the current request, because it reads the visitor's cookies. Never share it. */
export function createRequestClient(): LaffaClient {
  const env = readEnv()
  return createServerClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: AUTH_COOKIE,
    cookies: {
      getAll: () => Object.entries(getCookies()).map(([name, value]) => ({ name, value })),
      setAll(cookies, headers) {
        for (const { name, value, options } of cookies) setCookie(name, value, options)
        // They keep a response that sets a session out of shared caches.
        for (const [name, value] of Object.entries(headers)) setResponseHeader(name, value)
      },
    },
  })
}

/** The id from a verified token, or null for a guest. */
export async function getUserId(client: LaffaClient): Promise<string | null> {
  const { data, error } = await client.auth.getClaims()
  if (error) throw toAppError(error)
  return data?.claims.sub ?? null
}
