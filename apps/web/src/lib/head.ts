import type { Locale } from '@laffa/shared'

import { createAppI18n } from './i18n'

/** The page background: --background in @laffa/ui/globals.css. A test compares the two. */
export const THEME_COLOR = '#FBF5EC'

/** Head tags are built outside React, so they get their texts here. */
export const translator = (locale: Locale) => createAppI18n(locale).t

export function pageTitle(locale: Locale, name: (t: ReturnType<typeof translator>) => string) {
  const t = translator(locale)
  return { meta: [{ title: t('meta.pageTitle', { page: name(t) }) }] }
}
