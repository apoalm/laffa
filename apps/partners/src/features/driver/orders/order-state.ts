import type { DriverOrderSummary } from '@laffa/api'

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
type Amount = 'payStore' | 'collect' | 'collectNone' | 'storeRepays' | 'earned' | 'storeRepaid' | 'laffaRepays'
type State = { name: 'toStore' | 'toCustomer' | 'toReturn' | 'delivered' | 'failed' | 'returned' | 'cancelled'; look: Look; amount: [Amount, number | null] | null }

/** Where an order stands for its driver, and the one amount that matters then. */
export function orderState(order: DriverOrderSummary): State {
  switch (order.status) {
    case 'picked_up':
      return { name: 'toCustomer', look: 'open', amount: order.collectCents > 0 ? ['collect', order.collectCents] : ['collectNone', null] }
    case 'delivered':
      return { name: 'delivered', look: 'open', amount: ['earned', order.earnCents] }
    case 'cancelled':
      return { name: 'cancelled', look: 'closed', amount: null }
    case 'failed':
      if (mustGoBack(order)) return { name: 'toReturn', look: 'soldout', amount: ['storeRepays', order.payCents] }
      return order.returnedAt && !order.isRepaidByLaffa
        ? { name: 'returned', look: 'closed', amount: ['storeRepaid', order.payCents] }
        : { name: order.returnedAt ? 'returned' : 'failed', look: 'closed', amount: ['laffaRepays', order.payCents] }
    default:
      return { name: 'toStore', look: 'paused', amount: ['payStore', order.payCents] }
  }
}
