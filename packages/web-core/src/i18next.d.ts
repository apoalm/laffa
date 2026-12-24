import 'i18next'

// The texts this package needs from each site. A site types its own texts the same way, so this file
// counts only while the package itself is checked.
declare module 'i18next' {
  interface ResourceNamespaceMap {
    app: { meta: { title: string; description: string; pageTitle: string } }
  }
  interface CustomTypeOptions {
    defaultNS: 'app'
    fallbackNS: 'shared'
  }
}
