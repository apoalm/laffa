import type { Locale } from '@laffa/shared'

import { attempt } from './attempt'

export const LOCALE_COOKIE = 'laffa_locale'

/** The cookie holds the choice. The profile only carries it to other devices, so it may fail. */
export async function saveLocale(
  locale: Locale,
  deps: { writeCookie(locale: Locale): void; updateProfile(locale: Locale, signal: AbortSignal): Promise<void> },
  updateMs = 2000,
): Promise<void> {
  deps.writeCookie(locale)
  await attempt('locale: profile', (signal) => deps.updateProfile(locale, signal), updateMs)
}
