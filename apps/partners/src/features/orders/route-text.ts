import { type Locale, type Named, nameIn } from '@laffa/shared'
import type { TFunction } from 'i18next'

type StoreNames = { storeName: string; storeNameEn: string | null }

export const storeName = (locale: Locale, order: StoreNames) => (locale === 'en' ? (order.storeNameEn ?? order.storeName) : order.storeName)

/** From the store to the area. The name comes from a merchant, so it may run the other way: \u2068 and \u2069 keep it apart. */
export const routeText = (t: TFunction, locale: Locale, order: StoreNames & { zone: Named }) =>
  t('driver.orders.route', { store: `\u2068${storeName(locale, order)}\u2069`, zone: nameIn(locale, order.zone) })
