import type { Locale } from '@laffa/shared'
import type { i18n, TFunction } from 'i18next'

import globalsCss from '../globals.css?url'

type CreateI18n = (locale: Locale) => i18n

/** The page background: --background in @laffa/ui/globals.css. A test compares the two. */
export const THEME_COLOR = '#FBF5EC'

// Head tags are built outside React, so they get their texts here.

/** The head tags of every page. The locale is missing only if the page data itself failed to load. */
export function rootHead(createI18n: CreateI18n, locale: Locale = 'ar') {
  const { t } = createI18n(locale)
  return {
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: THEME_COLOR },
      { title: t('meta.title') },
      { name: 'description', content: t('meta.description') },
    ],
    links: [
      { rel: 'stylesheet', href: globalsCss },
      { rel: 'icon', type: 'image/png', href: '/favicon.png' },
      { rel: 'apple-touch-icon', href: '/icon-192.png' },
      { rel: 'manifest', href: `/manifest.webmanifest?lang=${locale}` },
    ],
  }
}

/** Makes the function that gives a page its title. */
export const createPageTitle = (createI18n: CreateI18n) => (locale: Locale, name: (t: TFunction) => string) => {
  const { t } = createI18n(locale)
  return { meta: [{ title: t('meta.pageTitle', { page: name(t) }) }] }
}
