import type { Offer, OfferState } from '@laffa/api'
import { cairoDayStart, cairoLastDayOf, formatDate, formatNumber, formatPrice, formatTime, joinList, type Locale, WEEK } from '@laffa/shared'
import type { TFunction } from 'i18next'

// How an offer is written, for its merchant and for an admin.

export const OFFER_LOOKS = { running: 'open', scheduled: 'rx', ended: 'closed', off: 'closed', stopped: 'soldout' } as const

/** "20%" or "EGP 15". */
export const discountText = (locale: Locale, offer: Pick<Offer, 'percent' | 'amount_cents'>) =>
  offer.percent === null ? formatPrice(offer.amount_cents ?? 0, locale) : `${formatNumber(offer.percent, locale)}%`

/** What it takes off, and from what. `target` is the name of the item or the category. */
export function offerName(t: TFunction, locale: Locale, offer: Offer, target: string | null | undefined): string {
  const value = discountText(locale, offer)
  if (offer.target === 'order') return t('merchant.offers.name.order', { value, min: formatPrice(offer.min_order_cents ?? 0, locale) })
  return t('merchant.offers.name.target', { value, target: offer.target === 'store' ? t('merchant.offers.targets.store') : (target ?? '') })
}

export const lastDay = (offer: Pick<Offer, 'ends_at'>, locale: Locale) => formatDate(cairoDayStart(cairoLastDayOf(offer.ends_at)), locale)

export function stateText(t: TFunction, locale: Locale, state: OfferState, offer: Pick<Offer, 'starts_at'>): string {
  return state === 'scheduled'
    ? t('merchant.offers.state.scheduled', { date: formatDate(offer.starts_at, locale) })
    : t(`merchant.offers.state.${state}`)
}

/** The days and hours of an offer that does not run all the time, or null. */
export function offerWhen(t: TFunction, locale: Locale, offer: Pick<Offer, 'weekdays' | 'daily_from' | 'daily_to'>): string | null {
  const days = WEEK.filter((day) => offer.weekdays?.includes(day)).map((day) => t(`days.${day}`))
  const hours = offer.daily_from && offer.daily_to ? [`${formatTime(offer.daily_from, locale)} – ${formatTime(offer.daily_to, locale)}`] : []
  const parts = [...days, ...hours]
  return parts.length > 0 ? joinList(locale, parts) : null
}
