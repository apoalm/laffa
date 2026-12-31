import { balanceQuery, type Subscription, type SubscriptionPeriod, subscriptionQuery } from '@laffa/api'
import { cairoDayStart, formatDate, formatPrice, formatShortDay, joinList, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CalendarPlus, Phone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { Box } from '../../orders/box'
import { ExtendSheet } from './extend-sheet'
import { daysLeft, lastDayOf, SOON_DAYS, SubscriptionBadge, useSubscriptionPrice } from './subscription-look'

const LINK = 'text-orange-700 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

function Periods({ periods }: { periods: readonly SubscriptionPeriod[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const day = (value: string) => formatShortDay(cairoDayStart(value), now, locale)
  const valueOf = ({ kind, cents, byName }: SubscriptionPeriod) =>
    kind === 'paid' ? formatPrice(cents ?? 0, locale) : t(`admin.subscriptions.period.${kind}`, { name: `\u2068${byName ?? ''}\u2069` })
  return (
    <Box>
      <h3 className="pb-2 text-option font-extrabold">{t('admin.subscriptions.periods')}</h3>
      <dl className="divide-y divide-sand-200 text-small">
        {periods.map((period) => (
          <div key={period.id} className="flex justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{t('wallet.note.subscription', { from: day(period.from), to: day(period.to) })}</dt>
            <dd className="text-end font-semibold">{valueOf(period)}</dd>
          </div>
        ))}
      </dl>
    </Box>
  )
}

function OpenSubscription({ subscription, onClose }: { subscription: Subscription; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const now = useNow()
  const price = useSubscriptionPrice()
  const { data: balance } = useQuery(balanceQuery(useSupabase(), subscription.id))
  const [isExtending, setIsExtending] = useState(false)
  const { id, name, phone, status, endsAt, renews, trades, center, periods } = subscription
  const hasStopped = status === 'expired'
  const money = (cents: number) => formatPrice(cents, locale)
  const short = !hasStopped && renews && price != null && balance !== undefined && daysLeft(subscription, now) <= SOON_DAYS ? price - balance : 0
  const registration = (
    <Link to="/admin/partners/$partnerId" params={{ partnerId: id }} search={{ tab: 'active' }} className={`${LINK} text-small font-semibold`}>
      {t('admin.subscriptions.registration')}
    </Link>
  )
  return (
    <Detail
      title={<bdi>{name}</bdi>}
      badge={<SubscriptionBadge subscription={subscription} />}
      action={registration}
      footer={
        <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
          <Button type="button" onClick={() => setIsExtending(true)} className="lg:flex-1">
            <CalendarPlus aria-hidden />
            {t('admin.subscriptions.extend')}
          </Button>
          {phone && (
            <Button asChild variant="secondary" className="lg:flex-1">
              <a href={`tel:${phone}`} aria-label={t('admin.orders.callFor', { name })}>
                <Phone aria-hidden />
                {t('admin.orders.call')}
              </a>
            </Button>
          )}
        </div>
      }
      onClose={onClose}
    >
      {!renews ? (
        <Notice tone="info">{t('admin.subscriptions.off')}</Notice>
      ) : (
        short > 0 && <Notice tone="warning">{t('admin.subscriptions.short', { amount: money(short), date: formatShortDay(endsAt, now, locale) })}</Notice>
      )}
      <Facts
        facts={[
          [t('admin.subscriptions.since'), hasStopped && formatDate(endsAt, locale)],
          // Without a price nothing ends, and the badge says so.
          [t('admin.subscriptions.until'), !hasStopped && price != null && formatDate(lastDayOf(subscription), locale)],
          [t('admin.subscriptions.pays'), price != null && money(price)],
          [
            t('admin.subscriptions.balance'),
            balance !== undefined && (
              <Link key="balance" to="/admin/money/wallets/$profileId" params={{ profileId: id }} className={LINK}>
                {money(balance)}
              </Link>
            ),
          ],
          [t('admin.subscriptions.renewal'), t(renews ? 'admin.subscriptions.on' : 'admin.subscriptions.isOff')],
          [t('admin.partners.terms.trades'), joinList(locale, trades.map((trade) => nameIn(locale, trade)))],
          [t('admin.partners.center'), nameIn(locale, center)],
        ]}
      />
      <Periods periods={periods} />
      {!isWide && <p className="px-1">{registration}</p>}
      {isExtending && <ExtendSheet subscription={subscription} onClose={() => setIsExtending(false)} />}
    </Detail>
  )
}

/** The subscription that is open in the list. */
export function SubscriptionDetail({ id, onClose }: { id: string; onClose(): void }) {
  const { data, error, isFetching, refetch } = useQuery(subscriptionQuery(useSupabase(), id))
  if (data) return <OpenSubscription subscription={data} onClose={onClose} />
  return <Detail onClose={onClose}>{error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}</Detail>
}
