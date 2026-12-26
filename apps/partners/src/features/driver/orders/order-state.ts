import type { DriverOrderSummary } from '@laffa/api'
import type { Locale } from '@laffa/shared'
import { nameIn } from '@laffa/shared'
import type { TFunction } from 'i18next'

export const storeName = (locale: Locale, order: { storeName: string; storeNameEn: string | null }) =>
  locale === 'en' ? (order.storeNameEn ?? order.storeName) : order.storeName

/** From the store to the area. The name comes from a merchant, so it may run the other way: \u2068 and \u2069 keep it apart. */
export const routeText = (t: TFunction, locale: Locale, order: Pick<DriverOrderSummary, 'storeName' | 'storeNameEn' | 'zone'>) =>
  t('driver.orders.route', { store: `\u2068${storeName(locale, order)}\u2069`, zone: nameIn(locale, order.zone) })

/** How many minutes are left until the items are ready, or null if they should be. */
export function minutesUntil(iso: string, now: number): number | null {
  const left = Math.ceil((Date.parse(iso) - now) / 60_000)
  return left > 0 ? left : null
}

export const DRIVER_TABS = ['offers', 'mine', 'done'] as const
export type DriverTab = (typeof DRIVER_TABS)[number]
