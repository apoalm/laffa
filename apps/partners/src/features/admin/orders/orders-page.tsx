import { adminDoneOrdersQuery, adminOrderByNumberQuery, type AdminWork } from '@laffa/api'
import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { ReceiptText, SearchX } from 'lucide-react'
import { type ReactNode, useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { OfflineNotice } from '../../dashboard/offline-notice'
import { Split } from '../../dashboard/split'
import { NumberSearch } from './number-search'
import { OrderRow } from './order-row'
import { ADMIN_ORDER_TABS, type AdminOrderTab } from './order-state'
import { useAlertOf, useOpenOrders } from './use-open-orders'

const EMPTY = {
  help: { title: 'admin.orders.emptyHelp', hint: 'admin.orders.emptyHelpHint' },
  active: { title: 'admin.orders.emptyActive', hint: undefined },
  done: { title: 'admin.orders.emptyDone', hint: undefined },
} as const

function OrderList({ orders, tab }: { orders: readonly AdminWork[]; tab: AdminOrderTab }) {
  const { t } = useTranslation()
  const alertOf = useAlertOf()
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
        <OrderRow key={order.id} order={order} alert={alertOf?.(order)} search={{ tab }} />
      ))}
    </ul>
  )
}

function OpenOrders({ tab }: { tab: 'help' | 'active' }) {
  const { stuck, moving, error, isRetrying, retry } = useOpenOrders()
  const orders = tab === 'help' ? stuck : moving
  if (orders) return <OrderList orders={orders} tab={tab} />
  return error ? <LoadFailed error={error} isRetrying={isRetrying} onRetry={retry} /> : <Loading />
}

function DoneOrders() {
  const { t } = useTranslation()
  const orders = useInfiniteQuery(adminDoneOrdersQuery(useSupabase()))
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

function FoundOrder({ number, tab }: { number: number; tab: AdminOrderTab }) {
  const { t } = useTranslation()
  const alertOf = useAlertOf()
  const found = useQuery(adminOrderByNumberQuery(useSupabase(), number))
  if (!found.data) {
    if (!found.isError) return <Loading />
    return <LoadFailed error={found.error} isRetrying={found.isFetching} onRetry={() => void found.refetch()} />
  }
  if (found.data.length === 0) {
    return (
      <div className="py-8">
        <EmptyState icon={SearchX} title={t('admin.orders.noResults')} />
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-3">
      {found.data.map((order) => (
        <OrderRow key={order.id} order={order} alert={alertOf?.(order)} search={{ tab, number }} />
      ))}
    </ul>
  )
}

type AdminOrdersPageProps = {
  tab: AdminOrderTab
  /** What is searched for, in the place of a tab. */
  number: number | undefined
  /** The order that is open, if any. */
  detail: ReactNode
}

/** Every order of every store, and every prescription that is none yet. */
export function AdminOrdersPage({ tab, number, detail }: AdminOrdersPageProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const { stuck, moving, error } = useOpenOrders()
  const counts = { help: stuck?.length ?? 0, active: moving?.length ?? 0, done: 0 }
  const options = ADMIN_ORDER_TABS.map((value) => {
    const label = t(`admin.orders.tabs.${value}`)
    return { value, label: counts[value] > 0 ? `${label} ${formatNumber(counts[value], locale)}` : label }
  })
  const { orderId } = useParams({ strict: false })
  // What is open stays open: it would close under somebody who types while they read.
  const search = useCallback(
    (next: number | undefined) =>
      void (orderId
        ? navigate({ to: '/admin/orders/$orderId', params: { orderId }, search: { tab, number: next }, replace: true })
        : navigate({ to: '/admin/orders', search: { tab, number: next }, replace: true })),
    [navigate, tab, orderId],
  )
  return (
    <Split
      title={t('admin.nav.orders')}
      toolbar={
        <>
          {error && stuck && <OfflineNotice />}
          <div className="flex shrink-0 flex-col gap-3 lg:max-w-6xl lg:flex-row-reverse lg:items-center lg:justify-between lg:gap-4">
            <NumberSearch number={number} place={`${tab} ${orderId}`} onChange={search} />
            <ChoiceRow
              look="chips"
              label={t('admin.nav.orders')}
              value={number === undefined ? tab : null}
              options={options}
              onChange={(next) => void navigate({ to: '/admin/orders', search: { tab: next }, replace: true })}
              className="shrink-0 max-lg:-mx-5 max-lg:px-5"
            />
          </div>
        </>
      }
      list={number !== undefined ? <FoundOrder number={number} tab={tab} /> : tab === 'done' ? <DoneOrders /> : <OpenOrders tab={tab} />}
      detail={detail}
      hasWideDetail
      empty={tab === 'done' || counts[tab] > 0 ? t('admin.orders.pick') : undefined}
    />
  )
}
