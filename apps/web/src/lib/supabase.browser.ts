import type { LaffaClient } from '@laffa/api'
import type { Database } from '@laffa/shared'
import { createBrowserClient } from '@supabase/ssr'

import { readEnv } from '../env'
import { AUTH_COOKIE } from './auth-cookie'
import { limitedFetch } from './limited-fetch'

/** In the browser @supabase/ssr returns the same client every time. */
export function getBrowserClient(): LaffaClient {
  const env = readEnv()
  return createBrowserClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: AUTH_COOKIE,
    global: { fetch: limitedFetch },
  })
}
