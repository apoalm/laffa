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
    // A hidden tab runs its timers once a minute, which is too late to keep the connection alive. A worker is not slowed.
    realtime: { worker: typeof Worker !== 'undefined' },
  })
}
