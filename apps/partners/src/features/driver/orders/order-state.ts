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

/** Items that the driver still has to bring back to their store. */
export const mustGoBack = (order: Pick<DriverOrderSummary, 'status' | 'isReturnable' | 'returnedAt'>) =>
  order.status === 'failed' && order.isReturnable && !order.returnedAt

type Look = 'open' | 'closed' | 'paused' | 'soldout'
type Amount = 'payStore' | 'collect' | 'storeRepays' | 'earned' | 'storeRepaid' | 'laffaRepays'
type State = { name: 'toStore' | 'toCustomer' | 'toReturn' | 'delivered' | 'failed' | 'returned' | 'cancelled'; look: Look; amount: [Amount, number] | null }

/** Where an order stands for its driver, and the one amount that matters then. */
export function orderState(order: DriverOrderSummary): State {
  switch (order.status) {
    case 'picked_up':
      return { name: 'toCustomer', look: 'open', amount: ['collect', order.collectCents] }
    case 'delivered':
      return { name: 'delivered', look: 'open', amount: ['earned', order.earnCents] }
    case 'cancelled':
      return { name: 'cancelled', look: 'closed', amount: null }
    case 'failed':
      if (mustGoBack(order)) return { name: 'toReturn', look: 'soldout', amount: ['storeRepays', order.payCents] }
      return order.returnedAt
        ? { name: 'returned', look: 'closed', amount: ['storeRepaid', order.payCents] }
        : { name: 'failed', look: 'closed', amount: ['laffaRepays', order.payCents] }
    default:
      return { name: 'toStore', look: 'paused', amount: ['payStore', order.payCents] }
  }
}
