import type { PublicSettings } from '@laffa/api'
import { type Locale, resolveLocale, type SessionProfile } from '@laffa/shared'

import { attempt } from './attempt'

/** What every page needs before it renders. */
export type Bootstrap = {
  locale: Locale
  supportPhone: string | null
  profile: SessionProfile | null
  /** A source failed or was too slow, so a null here may only mean "not known yet". */
  incomplete: boolean
}

/** Never rejects: a slow or broken Supabase must not stop the site from opening. */
export async function loadBootstrap(
  deps: {
    cookieLocale: string | null
    getSettings(signal: AbortSignal): Promise<PublicSettings>
    getProfile(signal: AbortSignal): Promise<SessionProfile | null>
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
    profile: profile ?? null,
    incomplete: settings === undefined || profile === undefined,
  }
}

/**
 * Combines incomplete page data with a later answer. A complete answer wins. Another incomplete one
 * only adds to what is known, and leaves the language alone, so the page never flips back and forth.
 */
export function mergeBootstrap(current: Bootstrap, next: Bootstrap): Bootstrap {
  if (!next.incomplete) return next
  return {
    locale: current.locale,
    supportPhone: next.supportPhone ?? current.supportPhone,
    profile: next.profile ?? current.profile,
    incomplete: true,
  }
}
