import { envUrl, parseEnv, siteEnv } from '@laffa/web-core/lib/env'
import type { SupabaseConfig } from '@laffa/web-core/lib/supabase-config'

const shape = { ...siteEnv, VITE_WEB_URL: envUrl }

/** Checked when a value is first needed, so the build and the tests run without any. */
export const readEnv = (source: Record<string, unknown> = import.meta.env) =>
  parseEnv(shape, source, 'apps/partners/.env.example')

export function supabaseConfig(): SupabaseConfig {
  const env = readEnv()
  return {
    url: env.VITE_SUPABASE_URL,
    publishableKey: env.VITE_SUPABASE_PUBLISHABLE_KEY,
    cookieName: 'laffa-partners-auth',
  }
}
