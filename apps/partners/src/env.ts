import { publicImageUrl } from '@laffa/shared'
import { envUrl, parseEnv, siteEnv } from '@laffa/web-core/lib/env'
import type { SupabaseConfig } from '@laffa/web-core/lib/supabase-config'
import { z } from 'zod'

const shape = {
  ...siteEnv,
  VITE_WEB_URL: envUrl,
  /** Where public photos are. Only the name of the host. */
  VITE_MEDIA_HOST: z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/),
}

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

export const pushKey = () => readEnv().VITE_PUSH_PUBLIC_KEY

/** The link of a public photo, from the path that the database keeps. */
export const imageUrl = (path: string) => publicImageUrl(readEnv().VITE_MEDIA_HOST, path)
