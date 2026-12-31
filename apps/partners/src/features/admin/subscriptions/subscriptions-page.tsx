import { SUBSCRIPTION_GROUPS, subscriptionCountsQuery, type SubscriptionGroup, subscriptionsQuery, type SubscriptionSummary } from '@laffa/api'
import { formatNumber, formatPrice, joinList, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Notice } from '@laffa/ui/components/notice'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { RefreshCw, Settings, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Split } from '../../dashboard/split'
import { SubscriptionBadge } from './subscription-look'

function SubscriptionRow({ subscription, tab }: { subscription: SubscriptionSummary; tab: SubscriptionGroup }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { id, name, trades, balanceCents } = subscription
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/admin/subscriptions/$craftsmanId"
        params={{ craftsmanId: id }}
        search={{ tab }}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="min-w-0 font-extrabold wrap-anywhere">
            <bdi>{name}</bdi>
          </span>{' '}
          <SubscriptionBadge subscription={subscription} />
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">
          {t('admin.subscriptions.has', { trades: joinList(locale, trades.map((trade) => nameIn(locale, trade))), amount: formatPrice(balanceCents, locale) })}
        </span>
      </Link>
    </li>
  )
}

function SubscriptionList({ tab }: { tab: SubscriptionGroup }) {
  const { t } = useTranslation()
  const list = useInfiniteQuery(subscriptionsQuery(useSupabase(), tab))
  if (!list.data) return list.isError ? <LoadFailed error={list.error} isRetrying={list.isFetching} onRetry={() => void list.refetch()} /> : <Loading />
  const rows = list.data.pages.flat()
  if (rows.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={RefreshCw} tone="navy" title={t('admin.subscriptions.empty')} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {rows.map((row) => (
          <SubscriptionRow key={row.id} subscription={row} tab={tab} />
        ))}
      </ul>
      {list.hasNextPage && (
        <Button variant="outline" block loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}

/** Free periods end, and there is no price yet. Nobody stops for that, and nobody pays. */
function PriceMissing({ count }: { count: number }) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 flex-col gap-3 lg:max-w-6xl lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <Notice tone="warning" icon={TriangleAlert} title={t('admin.subscriptions.setPrice')}>
          {t('admin.subscriptions.setPriceBody', { count })}
        </Notice>
      </div>
      <Button asChild variant="secondary">
        <Link to="/admin/settings">
          <Settings aria-hidden />
          {t('admin.subscriptions.openSettings')}
        </Link>
      </Button>
    </div>
  )
}

/** What the craftsmen pay to receive requests. `detail` is the one that is open, if any. */
export function SubscriptionsPage({ tab, detail }: { tab: SubscriptionGroup; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const { data: counts } = useQuery(subscriptionCountsQuery(useSupabase()))
  const options = SUBSCRIPTION_GROUPS.map((value) => {
    const label = t(`admin.subscriptions.tabs.${value}`)
    return { value, label: counts && counts[value] > 0 ? `${label} ${formatNumber(counts[value], locale)}` : label }
  })
  return (
    <Split
      title={t('admin.subscriptions.title')}
      // On a phone it is a page of "More".
      onBack={isWide ? undefined : () => void navigate({ to: '/admin/more' })}
      toolbar={
        <>
          {counts && counts.unpriced > 0 && <PriceMissing count={counts.unpriced} />}
          <ChoiceRow
            look="chips"
            label={t('admin.subscriptions.title')}
            value={tab}
            options={options}
            onChange={(next) => void navigate({ to: '/admin/subscriptions', search: { tab: next }, replace: true })}
            className="shrink-0 max-lg:-mx-5 max-lg:px-5"
          />
        </>
      }
      list={<SubscriptionList key={tab} tab={tab} />}
      detail={detail}
      empty={counts && counts[tab] > 0 ? t('admin.subscriptions.pick') : undefined}
    />
  )
}
