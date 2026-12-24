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

/** i18next keeps the objects it is given and writes to them, so every instance gets its own. */
const copy = (texts: object): Record<string, string> => JSON.parse(JSON.stringify(texts))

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
      ar: { app: copy(appResources.ar), shared: copy(ar) },
      en: { app: copy(appResources.en), shared: copy(en) },
    },
    defaultNS: 'app',
    fallbackNS: 'shared',
    // React escapes what it renders.
    interpolation: { escapeValue: false },
  })
  return instance
}
