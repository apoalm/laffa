import type { Locale } from '@laffa/shared'

/** What a merchant wrote has one language, and sometimes an English name beside it. */
export const ownName = (locale: Locale, item: { name: string; nameEn: string | null }) => (locale === 'en' && item.nameEn) || item.name

export const cartStoreName = (locale: Locale, cart: { storeName: string; storeNameEn: string | null }) =>
  ownName(locale, { name: cart.storeName, nameEn: cart.storeNameEn })

export const ownDescription = (locale: Locale, item: { description: string | null; descriptionEn: string | null }) =>
  (locale === 'en' && item.descriptionEn) || item.description
