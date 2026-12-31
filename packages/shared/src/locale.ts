export type Locale = 'ar' | 'en'
export type Direction = 'rtl' | 'ltr'

const isLocale = (value: unknown): value is Locale => value === 'ar' || value === 'en'

export function directionOf(locale: Locale): Direction {
  return locale === 'ar' ? 'rtl' : 'ltr'
}

/** Picks the first supported value: cookie, profile, admin default, then Arabic. */
export function resolveLocale(sources: {
  cookie?: string | null
  profile?: string | null
  fallback?: string | null
}): Locale {
  return [sources.cookie, sources.profile, sources.fallback].find(isLocale) ?? 'ar'
}

/** What an admin named in both languages. */
export type Named = { nameAr: string; nameEn: string }

export const nameIn = (locale: Locale, item: Named) => (locale === 'ar' ? item.nameAr : item.nameEn)

export const joinList = (locale: Locale, items: readonly string[]) => items.join(locale === 'ar' ? '، ' : ', ')

/** The same for things of which one is enough, such as "a plumber or an electrician". */
export const joinOr = (locale: Locale, items: readonly string[]) => new Intl.ListFormat(locale, { type: 'disjunction' }).format(items)

/**
 * The direction of something that was written in a chat. A browser goes by the first letter, and an Arabic sentence that begins with
 * the name of a medicine would come out in pieces.
 */
export const textDirection = (text: string): 'rtl' | 'auto' => (/[\u0600-\u06FF]/.test(text) ? 'rtl' : 'auto')
