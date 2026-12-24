import 'i18next'

import type app from './i18n/en.json'

// A key that does not exist fails the type check. The shared keys are typed in packages/shared.
declare module 'i18next' {
  interface ResourceNamespaceMap {
    app: typeof app
  }
  interface CustomTypeOptions {
    defaultNS: 'app'
    fallbackNS: 'shared'
  }
}
