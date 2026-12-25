import type { Database } from './database.types'
import { cairoTime, cairoWeekday } from './store-hours'

type OfferRow = Database['public']['Tables']['offers']['Row']

/** What decides whether an offer counts, and how much it takes off. */
export type OfferRule = Pick<
  OfferRow,
  | 'target' | 'product_id' | 'category_id' | 'discount_type' | 'percent' | 'amount_cents'
  | 'starts_at' | 'ends_at' | 'weekdays' | 'daily_from' | 'daily_to' | 'is_active' | 'stopped_at'
>

/** Customers pay cash, so a price ends on a quarter of a pound. */
const STEP = 25

/** The price of one piece or one kilo after an offer. private.discounted_cents in the database does the same. */
export function discountedCents(cents: number, offer: Pick<OfferRule, 'discount_type' | 'percent' | 'amount_cents'>): number {
  // Whole numbers until the last step, so that half a quarter is exact.
  const hundredths = offer.discount_type === 'percent' ? cents * (100 - (offer.percent ?? 0)) : (cents - (offer.amount_cents ?? 0)) * 100
  const rounded = Math.round(hundredths / (100 * STEP)) * STEP
  // Never more than the price, and never free.
  return Math.max(Math.min(rounded, cents), Math.min(STEP, cents))
}

/** Its days and hours count in Cairo. Hours that pass midnight belong to the day on which they start. */
export function offerRunsAt(offer: OfferRule, now: number): boolean {
  if (!offer.is_active || offer.stopped_at || now < Date.parse(offer.starts_at) || now >= Date.parse(offer.ends_at)) return false
  const today = cairoWeekday(now)
  const isOn = (weekday: number) => !offer.weekdays || offer.weekdays.includes(weekday)
  if (!offer.daily_from || !offer.daily_to) return isOn(today)
  const [from, to] = [offer.daily_from.slice(0, 5), offer.daily_to.slice(0, 5)]
  const time = cairoTime(now)
  if (from < to) return isOn(today) && time >= from && time < to
  return (isOn(today) && time >= from) || (isOn((today + 6) % 7) && time < to)
}

type Priced = { id: string; category_id: string; price_cents: number }

const concerns = (offer: OfferRule, product: Priced) =>
  offer.target === 'store' ||
  (offer.target === 'product' && offer.product_id === product.id) ||
  (offer.target === 'category' && offer.category_id === product.category_id)

/** An item gets the best offer only, and never two together. An offer on the whole order is not one of them. */
export function bestOffer<Offer extends OfferRule>(
  product: Priced,
  offers: readonly Offer[],
  now: number,
): { offer: Offer; cents: number } | null {
  let best: { offer: Offer; cents: number } | null = null
  for (const offer of offers) {
    if (!concerns(offer, product) || !offerRunsAt(offer, now)) continue
    const cents = discountedCents(product.price_cents, offer)
    if (cents < (best?.cents ?? product.price_cents)) best = { offer, cents }
  }
  return best
}
