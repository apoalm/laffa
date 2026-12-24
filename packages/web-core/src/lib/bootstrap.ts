import type { PublicSettings } from '@laffa/api'
import { type Locale, resolveLocale, type SessionProfile } from '@laffa/shared'

import { attempt } from './attempt'

/** What every page needs before it renders. */
export type Bootstrap = {
  locale: Locale
  supportPhone: string | null
  profile: SessionProfile | null
  // False if the last answer failed or was too slow. What is above is then the last one known, if any.
  settingsKnown: boolean
  profileKnown: boolean
}

/** True if nobody can say yet who the visitor is. Nobody is taken for a guest until that is certain. */
export const isAccountUnknown = ({ profile, profileKnown }: Pick<Bootstrap, 'profile' | 'profileKnown'>) =>
  !profile && !profileKnown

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
    settingsKnown: settings !== undefined,
    profileKnown: profile !== undefined,
  }
}

/**
 * Combines page data with a later answer, which wins where it knows something. The language changes only
 * once everything is known, so the page never flips back and forth.
 */
export function mergeBootstrap(current: Bootstrap, next: Bootstrap): Bootstrap {
  const { supportPhone, settingsKnown, locale: defaultLocale } = next.settingsKnown ? next : current
  const { profile, profileKnown, locale: ownLocale } = next.profileKnown ? next : current
  const locale = settingsKnown && profileKnown ? (profile?.locale ? ownLocale : defaultLocale) : current.locale
  return { locale, supportPhone, settingsKnown, profile, profileKnown }
}
