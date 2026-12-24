import type { LaffaClient } from '@laffa/api'
import type { Database } from '@laffa/shared'
import { createBrowserClient } from '@supabase/ssr'

import { limitedFetch } from './limited-fetch'
import { authCookie, type SupabaseConfig } from './supabase-config'

/** In the browser @supabase/ssr returns the same client every time. */
export function getBrowserClient(config: SupabaseConfig): LaffaClient {
  return createBrowserClient<Database>(config.url, config.publishableKey, {
    cookieOptions: authCookie(config),
    global: { fetch: limitedFetch },
  })
}
