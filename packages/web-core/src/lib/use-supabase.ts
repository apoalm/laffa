import type { LaffaClient } from '@laffa/api'

import { useSite } from '../site'
import { getBrowserClient } from './supabase.browser'

/** The client of this browser. Only for routes that the server does not render (`ssr: 'data-only'`). */
export function useSupabase(): LaffaClient {
  return getBrowserClient(useSite().supabase())
}
