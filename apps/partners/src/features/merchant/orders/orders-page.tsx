import { doneOrdersQuery, openOrdersQuery, ORDER_TABS, type OrderTab, type StoreWork, workTab } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { ReceiptText } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useNow } from '../../../lib/use-now'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { Split } from '../../dashboard/split'
import { useReception } from '../reception/reception'
import { LivePill, StartCard } from '../reception/reception-parts'
import { useMyStore } from '../shell/my-store'
import { WorkCard } from './order-card'

const EMPTY = {
  new: { title: 'merchant.orders.emptyNew', hint: 'merchant.orders.emptyNewHint' },
  active: { title: 'merchant.orders.emptyActive', hint: undefined },
  done: { title: 'merchant.orders.emptyDone', hint: undefined },
} as const

function OrderList({ orders, tab }: { orders: StoreWork[]; tab: OrderTab }) {
  const { t } = useTranslation()
  const now = useNow()
  if (orders.length === 0) {
    const { title, hint } = EMPTY[tab]
    return (
      <div className="py-8">
        <EmptyState icon={ReceiptText} title={t(title)} description={hint && t(hint)} />
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {orders.map((order) => (
        <WorkCard key={order.id} work={order} tab={tab} now={now} />
      ))}
    </ul>
  )
}

function OpenOrders({ tab }: { tab: Exclude<OrderTab, 'done'> }) {
  const orders = useQuery(openOrdersQuery(useSupabase(), useMyStore().id))
  if (orders.data) return <OrderList orders={orders.data.filter((order) => workTab(order) === tab)} tab={tab} />
  if (!orders.isError) return <Loading />
  return <LoadFailed error={orders.error} isRetrying={orders.isFetching} onRetry={() => void orders.refetch()} />
}

function DoneOrders() {
  const { t } = useTranslation()
  const orders = useInfiniteQuery(doneOrdersQuery(useSupabase(), useMyStore().id))
  if (!orders.data) {
    if (!orders.isError) return <Loading />
    return <LoadFailed error={orders.error} isRetrying={orders.isFetching} onRetry={() => void orders.refetch()} />
  }
  return (
    <div className="flex flex-col gap-3">
      <OrderList orders={orders.data.pages.flat()} tab="done" />
      {orders.hasNextPage && (
        <Button variant="outline" block loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
          {t('common.loadMore')}
        </Button>
      )}
    </div>
  )
}

/** The orders of the store. `detail` is the one that is open, if any. */
export function OrdersPage({ tab, detail }: { tab: OrderTab; detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { isReceiving, isOffline } = useReception()
  const { data: open = [] } = useQuery(openOrdersQuery(useSupabase(), useMyStore().id))
  const options = ORDER_TABS.map((value) => {
    const label = t(`merchant.orders.tabs.${value}`)
    const count = open.filter((order) => workTab(order) === value).length
    return { value, label: count > 0 ? `${label} ${formatNumber(count, locale)}` : label }
  })
  return (
    <Split
      title={t('merchant.nav.orders')}
      action={isReceiving && <p className="text-hint text-muted-foreground max-lg:text-center">{t('merchant.reception.keepOpen')}</p>}
      toolbar={
        <>
          {isOffline && <OfflineNotice />}
          <StartCard />
          {/* A wide screen has it in the column at the side. */}
          <LivePill className="lg:hidden" />
          <ChoiceRow
            look="chips"
            label={t('merchant.nav.orders')}
            value={tab}
            options={options}
            onChange={(next) => void navigate({ to: '/merchant/orders', search: { tab: next }, replace: true })}
            className="shrink-0 max-lg:-mx-5 max-lg:px-5"
          />
        </>
      }
      list={tab === 'done' ? <DoneOrders /> : <OpenOrders key={tab} tab={tab} />}
      detail={detail}
      hasWideDetail
      empty={tab === 'done' || open.some((order) => workTab(order) === tab) ? t('merchant.orders.pick') : undefined}
    />
  )
}
