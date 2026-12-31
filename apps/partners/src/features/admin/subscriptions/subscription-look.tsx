import { platformSettingsQuery, type Subscription } from '@laffa/api'
import { cairoDaysAgo, cairoDayStart, cairoLastDayOf } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { usePastDay } from '../../../lib/use-past-day'

type Ends = Pick<Subscription, 'status' | 'endsAt'>

/** As in the database: from here on it needs an admin, if the balance is short. */
export const SOON_DAYS = 3
/** How many days are left, today included. */
export const daysLeft = ({ endsAt }: Ends, now: number) => -cairoDaysAgo(endsAt, now)
/** The last day that is paid for, or free. */
export const lastDayOf = ({ endsAt }: Ends) => cairoDayStart(cairoLastDayOf(endsAt))

/** Undefined until it is read, and null while the admins have not decided on one. */
export function useSubscriptionPrice(): number | null | undefined {
  const { data } = useQuery({ ...platformSettingsQuery(useSupabase()), staleTime: 60_000 })
  return data?.subscription_cents
}

/** When it ends, or since when it is over. Without a price nothing ends. */
export function SubscriptionBadge({ subscription }: { subscription: Ends }) {
  const { t } = useTranslation()
  const now = useNow()
  const pastDay = usePastDay()
  const price = useSubscriptionPrice()
  if (subscription.status === 'expired') return <Badge variant="soldout">{t('admin.subscriptions.stoppedOn', { day: pastDay(subscription.endsAt) })}</Badge>
  if (price === null) return <Badge variant="new">{t('admin.subscriptions.noPriceYet')}</Badge>
  const days = daysLeft(subscription, now)
  return <Badge variant={days <= SOON_DAYS ? 'urgent' : 'open'}>{t('admin.subscriptions.endsIn', { count: Math.max(days, 0) })}</Badge>
}
