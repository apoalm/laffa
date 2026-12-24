import { createInstance, type i18n } from 'i18next'

import type { Locale } from '../locale'
import ar from './ar.json'
import en from './en.json'

declare module 'i18next' {
  // Types the keys of the shared texts. Each app adds its own `app` namespace the same way.
  interface ResourceNamespaceMap {
    shared: typeof en
  }
}

/**
 * A new instance every time, ready at once. The server renders both languages at the same moment,
 * so the global i18next instance is never used.
 *
 * A key is looked up in the app's texts first, then in the shared ones.
 */
export function createI18n(locale: Locale, appResources: { ar: object; en: object }): i18n {
  const instance = createInstance()
  void instance.init({
    lng: locale,
    fallbackLng: false,
    initAsync: false,
    resources: {
      ar: { app: appResources.ar, shared: ar },
      en: { app: appResources.en, shared: en },
    },
    defaultNS: 'app',
    fallbackNS: 'shared',
    // React escapes what it renders.
    interpolation: { escapeValue: false },
  })
  return instance
}
