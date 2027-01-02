import { driverDoneOrdersQuery } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { PackageCheck } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Split } from '../../dashboard/split'
import { OffersList } from '../offers/offers-list'
import { useShift } from '../shift/shift'
import { DriverPushCard, DriverShiftCard } from '../shift/shift-parts'
import { OrderRow } from './order-row'
import type { DriverTab } from './order-state'
import { DRIVER_TABS } from './order-state'

function MyOrders() {
  const { t } = useTranslation()
  const { orders } = useShift()
  if (orders.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={PackageCheck} title={t('driver.orders.emptyMine')} description={t('driver.orders.emptyMineHint')} />
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {orders.map((order) => (
        <OrderRow key={order.id} order={order} tab="mine" />
      ))}
    </ul>
  )
}

function DoneOrders() {
  const { t } = useTranslation()
  const { userId } = useShift()
  const done = useInfiniteQuery(driverDoneOrdersQuery(useSupabase(), userId))
  if (!done.data) {
    if (!done.isError) return <Loading />
    return <LoadFailed error={done.error} isRetrying={done.isFetching} onRetry={() => void done.refetch()} />
  }
  const orders = done.data.pages.flat()
  if (orders.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={PackageCheck} title={t('driver.orders.emptyDone')} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} tab="done" />
        ))}
      </ul>
      {done.hasNextPage && (
        <Button variant="outline" block loading={done.isFetchingNextPage} onClick={() => void done.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}

/** The orders to take, those in hand and those that are over. `detail` is the one that is open, if any. */
export function DriverOrdersPage({ tab: asked, detail }: { tab: DriverTab | undefined; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { driving, offers = [], orders } = useShift()
  // Decided once: an order that comes later must not take the list away under a thumb.
  const [first] = useState<DriverTab>(orders.length > 0 ? 'mine' : 'offers')
  const wanted = asked ?? first
  // What can be taken does not open: its card says it all.
  const tab = detail && wanted === 'offers' ? 'mine' : wanted
  const counts = { offers: driving.state === 'ready' ? offers.length : 0, mine: orders.length, done: 0 }
  const options = DRIVER_TABS.map((value) => {
    const label = t(`driver.orders.tabs.${value}`)
    return { value, label: counts[value] > 0 ? `${label} ${formatNumber(counts[value], locale)}` : label }
  })
  return (
    <Split
      title={t('driver.nav.orders')}
      toolbar={
        <>
          <DriverShiftCard />
          <DriverPushCard />
          <ChoiceRow
            look="chips"
            label={t('driver.nav.orders')}
            value={tab}
            options={options}
            onChange={(next) => void navigate({ to: '/driver/orders', search: { tab: next }, replace: true })}
            className="shrink-0 max-lg:-mx-5 max-lg:px-5"
          />
        </>
      }
      list={tab === 'offers' ? <OffersList /> : tab === 'mine' ? <MyOrders /> : <DoneOrders />}
      isListWide={tab === 'offers'}
      detail={detail}
      empty={tab === 'done' || orders.length > 0 ? t('driver.orders.pick') : undefined}
    />
  )
}
