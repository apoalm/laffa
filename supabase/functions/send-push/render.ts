import ar from './ar.json' with { type: 'json' }
import en from './en.json' with { type: 'json' }

type Locale = 'ar' | 'en'

/** The values that the database lets out. private.push_values lists them for each kind. */
export type PushDetails = {
  number?: number
  price_cents?: number
  count?: number
  store?: string
  store_en?: string | null
  zone_ar?: string
  zone_en?: string
  trade_ar?: string
  trade_en?: string
  timing?: 'now' | 'scheduled'
  on?: string | null
  period?: 'morning' | 'afternoon' | 'evening' | null
  about?: 'order' | 'service'
}

const BOOKS = { ar, en }
const NAMES = { ar: 'لفه', en: 'Laffa' }
const DAY_MS = 86_400_000

/** The same as formatPrice of packages/shared, which a function cannot import: its own imports have no file endings. A test compares the two. */
export function price(cents: number, locale: Locale): string {
  const digits = cents % 100 === 0 ? 0 : 2
  const amount = new Intl.NumberFormat('en-EG', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100)
  return locale === 'ar' ? `${amount}\u00A0ج.م` : `EGP\u00A0${amount}`
}

/** When a craftsman is needed, as it stands in a sentence. A request is for one of the next seven days, so the name of the day is enough. */
function when({ on, period }: PushDetails, locale: Locale, now: number): string {
  const texts = BOOKS[locale].when
  if (!on || !period) return texts.now
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now)
  const ahead = Math.round((Date.parse(on) - Date.parse(today)) / DAY_MS)
  const day = ahead === 0 ? texts.day.today : ahead === 1 ? texts.day.tomorrow : texts.weekdays[new Date(on).getUTCDay()]!
  return texts.words[period].replace('{{day}}', day)
}

/** What stands on the screen, in the language of its reader. */
export function render({ kind, locale, details }: { kind: string; locale: Locale; details: PushDetails }, now: number): { title: string; body: string } {
  const texts = (BOOKS[locale].kinds as Record<string, Record<string, string> | undefined>)[kind]
  // A kind that is newer than this function.
  if (!texts) return { title: NAMES[locale], body: '' }

  const { number, price_cents: cents, count, store, store_en } = details
  const inLocale = (arabic?: string, english?: string) => (locale === 'ar' ? arabic : english)
  const values: Record<string, string | undefined> = {
    // Without the two marks, the # of a number moves to its other side in an Arabic line.
    number: number === undefined ? undefined : `\u2066#${number}\u2069`,
    price: cents === undefined ? undefined : price(cents, locale),
    count: count === undefined ? undefined : new Intl.NumberFormat('en-EG').format(count),
    store: inLocale(store, store_en ?? store),
    zone: inLocale(details.zone_ar, details.zone_en),
    trade: inLocale(details.trade_ar, details.trade_en),
    when: when(details, locale, now),
  }
  const form = new Intl.PluralRules(locale).select(count ?? 0)
  const write = (part: 'title' | 'body') =>
    (texts[part] ?? texts[`${part}_${form}`] ?? texts[`${part}_other`] ?? '').replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] ?? '').trim()
  return { title: write('title'), body: write('body') }
}
