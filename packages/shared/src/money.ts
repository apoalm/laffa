import type { Locale } from './locale'

const NBSP = '\u00A0'

// Both languages show Latin digits with the same separators.
const NUMBER_TAGS: Record<Locale, string> = { ar: 'en-EG', en: 'en-EG' }

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(NUMBER_TAGS[locale]).format(value)
}

/** Formats an amount in piasters. The currency is added by hand to match the design. */
export function formatPrice(cents: number, locale: Locale): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Price must be a whole number of piasters, got ${cents}`)
  }
  const digits = cents % 100 === 0 ? 0 : 2
  const amount = new Intl.NumberFormat(NUMBER_TAGS[locale], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100)
  return locale === 'ar' ? `${amount}${NBSP}ج.م` : `EGP${NBSP}${amount}`
}
