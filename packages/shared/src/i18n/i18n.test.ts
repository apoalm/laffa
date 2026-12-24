import { describe, expect, it } from 'vitest'

import ar from './ar.json'
import { createI18n } from './create-i18n'
import en from './en.json'

const app = { ar: { home: { hello: 'أهلًا {{name}}' } }, en: { home: { hello: 'Hello {{name}}' } } }

/** Every translation file of the repo, so a new app is covered without touching this test. */
const files = import.meta.glob<Record<string, unknown>>(
  ['./*.json', '../../../../apps/*/src/i18n/*.json'],
  { eager: true, import: 'default' },
)

function flatten(value: unknown, path = ''): [key: string, text: unknown][] {
  if (typeof value !== 'object' || value === null) return [[path, value]]
  return Object.entries(value).flatMap(([key, child]) => flatten(child, path ? `${path}.${key}` : key))
}

/** Languages have different plural forms, so for the comparison all forms of a text are one: "other". */
function withoutPlurals(entries: [key: string, text: unknown][]) {
  return entries.flatMap(([key, text]): typeof entries => {
    const form = /_(zero|one|two|few|many|other)$/.exec(key)?.[1]
    if (!form) return [[key, text]]
    return form === 'other' ? [[key.replace(/_other$/, ''), text]] : []
  })
}

const placeholders = (text: unknown) => String(text).match(/{{.*?}}/g)?.sort() ?? []

describe('translation files', () => {
  const folders = Object.keys(files)
    .filter((path) => path.endsWith('/ar.json'))
    .map((path) => path.replace('ar.json', ''))

  it('finds the shared files and the files of both apps', () => {
    expect(folders).toEqual(expect.arrayContaining(['./', '../../../../apps/web/src/i18n/', '../../../../apps/partners/src/i18n/']))
  })

  it.each(folders)('has the same keys and placeholders in both languages: %s', (folder) => {
    const arabic = withoutPlurals(flatten(files[`${folder}ar.json`]))
    const english = withoutPlurals(flatten(files[`${folder}en.json`]))
    const shape = (entries: typeof arabic) =>
      entries.map(([key, text]) => [key, placeholders(text)] as const).sort(([a], [b]) => (a < b ? -1 : 1))
    expect(shape(arabic)).toEqual(shape(english))
  })

  it.each(Object.entries(files))('has every plural form that its language needs: %s', (path, file) => {
    const forms = new Intl.PluralRules(path.endsWith('/ar.json') ? 'ar' : 'en').resolvedOptions().pluralCategories
    const keys = flatten(file).map(([key]) => key)
    for (const key of keys.filter((name) => name.endsWith('_other'))) {
      const all = keys.filter((name) => name.replace(/_[a-z]+$/, '') === key.replace(/_other$/, ''))
      expect(all.sort(), key).toEqual(forms.map((form) => key.replace(/other$/, form)).sort())
    }
  })

  it.each(Object.entries(files))('has no empty value: %s', (_path, file) => {
    for (const [key, text] of flatten(file)) {
      expect(text, key).toBeTypeOf('string')
      expect(String(text).trim(), key).not.toBe('')
    }
  })

  it.each(Object.entries(files).filter(([path]) => path.endsWith('/en.json')))(
    'uses the typographic apostrophe: %s',
    (_path, file) => {
      expect(flatten(file).filter(([, text]) => String(text).includes("'"))).toEqual([])
    },
  )
})

describe('createI18n', () => {
  it('is ready at once, with the shared texts and the app texts', () => {
    const i18n = createI18n('ar', app)
    expect(i18n.language).toBe('ar')
    expect(i18n.t('home.hello' as never, { name: 'سارة' })).toBe('أهلًا سارة')
    expect(i18n.t('shared:account.guest.title')).toBe(ar.account.guest.title)
  })

  it('finds a shared text without naming its namespace', () => {
    expect(createI18n('en', app).t('account.guest.title' as never)).toBe(en.account.guest.title)
  })

  it('keeps instances apart, because the server renders both languages at once', async () => {
    const arabic = createI18n('ar', app)
    const english = createI18n('en', app)
    const title = (i18n: typeof arabic) => i18n.t('shared:account.guest.title')
    // Saved first: a change must not reach the files either, so they cannot be what we compare with.
    const expected = { ar: ar.account.guest.title, en: en.account.guest.title }
    expect([title(arabic), title(english)]).toEqual([expected.ar, expected.en])

    await english.changeLanguage('ar')
    english.addResource('ar', 'shared', 'account.guest.title', 'changed')
    english.addResource('ar', 'app', 'home.hello', 'changed')
    expect(title(english)).toBe('changed')
    expect(title(arabic)).toBe(expected.ar)
    expect(title(createI18n('ar', app))).toBe(expected.ar)
    expect(arabic.t('home.hello' as never, { name: 'سارة' })).toBe('أهلًا سارة')
  })

  it('does not escape values, since React does', () => {
    expect(createI18n('en', app).t('home.hello' as never, { name: 'A & B' })).toBe('Hello A & B')
  })
})

it('says how long ago something was, in the forms of each language', () => {
  const say = (locale: 'ar' | 'en', unit: 'hours' | 'days', count: number) => createI18n(locale, app).t(`shared:ago.${unit}`, { count })
  expect([1, 2, 3, 11].map((count) => say('ar', 'hours', count))).toEqual(['من ساعة', 'من ساعتين', 'من 3 ساعات', 'من 11 ساعة'])
  expect([1, 3].map((count) => say('en', 'days', count))).toEqual(['Yesterday', '3 days ago'])
})
