import { cairoDayStart, cairoDaysAgo, cairoLastDayOf, type Crafting, formatDate, formatPrice, formatShortDay } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

type Subscription = Crafting['subscription']

/** How many days are left, today included. */
export const daysLeft = ({ endsAt }: Subscription, now: number) => -cairoDaysAgo(endsAt, now)
/** The last day that is paid for, or free. */
export const lastDayOf = ({ endsAt }: Subscription) => cairoDayStart(cairoLastDayOf(endsAt))

/** A period ends at midnight, and the daily job takes the next month some minutes later. */
const RENEWING_MS = 15 * 60_000
/** It is over, but only until the job has run: the money is there. */
export const isRenewing = ({ status, renews, priceCents, endsAt }: Subscription, balanceCents: number | undefined, now: number) =>
  status === 'expired' && renews && priceCents !== null && balanceCents !== undefined && balanceCents >= priceCents && now - Date.parse(endsAt) < RENEWING_MS

/** How a subscription stands, in one word and in one sentence. */
export function useSubscriptionText() {
  const { t } = useTranslation()
  const locale = useLocale()
  return (subscription: Subscription, now: number): { name: 'free' | 'running' | 'stopped'; look: 'new' | 'open' | 'soldout'; text: string } => {
    const { status, renews, priceCents, endsAt } = subscription
    if (status === 'expired') return { name: 'stopped', look: 'soldout', text: t('craftsman.subscription.stoppedSince', { date: formatShortDay(endsAt, now, locale) }) }
    const name = status === 'trial' || priceCents === null ? 'free' : 'running'
    const look = name === 'free' ? 'new' : 'open'
    // Until admins decide on a price, no period ends.
    if (priceCents === null) return { name, look, text: t('craftsman.subscription.noPrice') }
    const date = formatDate(lastDayOf(subscription), locale)
    if (!renews) return { name, look, text: t('craftsman.subscription.endsOn', { date }) }
    return { name, look, text: t(`craftsman.subscription.${name}Until`, { date, price: formatPrice(priceCents, locale) }) }
  }
}
