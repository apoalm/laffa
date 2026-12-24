import type { PublicSettings } from '@laffa/api'
import { type Locale, resolveLocale, type SessionProfile } from '@laffa/shared'

import { attempt } from './attempt'

/** What every page needs before it renders. */
export type Bootstrap = {
  locale: Locale
  supportPhone: string | null
  profile: SessionProfile | null
}

/** Never rejects: a slow or broken Supabase must not stop the site from opening. */
export async function loadBootstrap(
  deps: {
    cookieLocale: string | null
    getSettings(): Promise<PublicSettings>
    getProfile(): Promise<SessionProfile | null>
  },
  { settingsMs = 2000, profileMs = 5000 }: { settingsMs?: number; profileMs?: number } = {},
): Promise<Bootstrap> {
  const [settings, profile] = await Promise.all([
    attempt('bootstrap: settings', deps.getSettings, settingsMs),
    attempt('bootstrap: profile', deps.getProfile, profileMs),
  ])
  return {
    locale: resolveLocale({
      cookie: deps.cookieLocale,
      profile: profile?.locale,
      fallback: settings?.defaultLocale,
    }),
    supportPhone: settings?.supportPhone ?? null,
    profile,
  }
}
