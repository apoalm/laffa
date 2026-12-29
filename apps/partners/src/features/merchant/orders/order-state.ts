import { type OrderSummary, type PrescriptionRequest, waitsForReturn } from '@laffa/api'
import type { TFunction } from 'i18next'

type Look = 'open' | 'closed' | 'paused' | 'new' | 'soldout'

const MINUTE = 60_000
/** For this long an order counts as one that has just come. */
const FRESH = 2 * MINUTE

type State = { text: string; look: Look }

const newOrWaiting = (t: TFunction, createdAt: string, now: number): State =>
  now - Date.parse(createdAt) < FRESH
    ? { text: t('merchant.orders.state.new'), look: 'new' }
    : { text: t('merchant.orders.state.waiting'), look: 'soldout' }

/** The same for a prescription that is no order. */
export function requestState(t: TFunction, { status, createdAt, firstReplyAt, waitingSince, quotedAt }: PrescriptionRequest, now: number): State {
  switch (status) {
    case 'pending':
      return firstReplyAt === null ? newOrWaiting(t, createdAt, now) : { text: t('merchant.orders.state.waiting'), look: 'soldout' }
    case 'cancelled':
      return { text: t('merchant.orders.state.cancelled'), look: 'closed' }
    case 'accepted':
      return { text: t('merchant.rx.request'), look: 'open' }
    case 'expired':
      return { text: t(quotedAt === null ? 'merchant.rx.chat.abandoned' : 'merchant.rx.state.expired'), look: 'closed' }
    default:
      // After the quote the customer asked for something else.
      if (status === 'quoted' && waitingSince !== null) return { text: t('merchant.orders.state.waiting'), look: 'soldout' }
      return { text: t(`merchant.rx.state.${status}`), look: status === 'quoted' ? 'paused' : status === 'rejected' ? 'soldout' : 'closed' }
  }
}

/** Where an order stands, in the words of the store. */
export function orderState(t: TFunction, order: OrderSummary, now: number): State {
  switch (order.status) {
    case 'pending':
      return newOrWaiting(t, order.createdAt, now)
    case 'accepted': {
      const readyAt = Date.parse(order.acceptedAt ?? order.createdAt) + (order.prepMinutes ?? 0) * MINUTE
      const left = Math.ceil((readyAt - now) / MINUTE)
      return left > 0
        ? { text: t('merchant.orders.state.preparing', { count: left }), look: 'paused' }
        : { text: t('merchant.orders.state.late'), look: 'soldout' }
    }
    case 'driver_assigned':
      return { text: t('merchant.orders.state.driverComing'), look: 'open' }
    case 'picked_up':
      return { text: t('merchant.orders.state.pickedUp'), look: 'open' }
    case 'delivered':
      return { text: t('merchant.orders.state.delivered'), look: 'open' }
    case 'rejected':
      return { text: t('merchant.orders.state.rejected'), look: 'soldout' }
    case 'cancelled':
      return { text: t('merchant.orders.state.cancelled'), look: 'closed' }
    case 'failed':
      if (waitsForReturn(order)) return { text: t('merchant.orders.state.toReturn'), look: 'soldout' }
      return order.returnedAt
        ? { text: t('merchant.orders.state.returned'), look: 'closed' }
        : { text: t('merchant.orders.state.failed'), look: 'closed' }
  }
}
