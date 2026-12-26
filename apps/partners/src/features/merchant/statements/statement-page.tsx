import { monthOrdersQuery, mySalesQuery, type Sales, statementsQuery } from '@laffa/api'
import { formatDate, formatMonth, formatNumber, formatPercent, formatPrice, isMonth, monthOf } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Navigate, useNavigate } from '@tanstack/react-router'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Facts } from '../../dashboard/detail'
import { DashboardPage } from '../../dashboard/page'
import { useMyStore } from '../shell/my-store'

/** The orders that the commission was counted on. */
function MonthOrders({ month }: { month: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const orders = useInfiniteQuery(monthOrdersQuery(useSupabase(), useMyStore().id, month))
  if (!orders.data) {
    if (!orders.isError) return <Loading />
    return <LoadFailed error={orders.error} isRetrying={orders.isFetching} onRetry={() => void orders.refetch()} />
  }
  const sold = orders.data.pages.flat()
  if (sold.length === 0) return null
  return (
    <Card>
      <h2 id={titleId} className="text-title font-extrabold">
        {t('merchant.statements.list')}
      </h2>
      <ul aria-labelledby={titleId} className="divide-y divide-sand-200">
        {sold.map((order) => (
          <li key={order.id} className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0">
              <span className="block font-semibold">
                {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
              </span>
              <span className="block text-hint text-muted-foreground">{formatDate(order.deliveredAt, locale)}</span>
            </span>
            <span className="shrink-0 font-extrabold">{formatPrice(order.cents, locale)}</span>
          </li>
        ))}
      </ul>
      {orders.hasNextPage && (
        <Button type="button" variant="secondary" block loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()} className="mt-2">
          {t('common.loadMore')}
        </Button>
      )}
    </Card>
  )
}

function StatementView({ month, sales, isRunning }: { month: string; sales: Sales; isRunning: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <>
      {/* The facts are made for a panel, which this page does not have. */}
      <div className="lg:rounded-xl lg:bg-card lg:p-4 lg:shadow-sm">
        <Facts
          facts={[
            [t('merchant.statements.orders'), formatNumber(sales.ordersCount, locale)],
            [t('merchant.statements.sales'), formatPrice(sales.salesCents, locale)],
            [t('merchant.statements.rate'), <bdi key="rate" dir="ltr">{`${formatPercent(sales.rateBps)}%`}</bdi>],
            [t(isRunning ? 'merchant.statements.soFar' : 'merchant.statements.taken'), formatPrice(sales.commissionCents, locale)],
          ]}
        />
      </div>
      <p className="text-hint text-muted-foreground">{t('merchant.statements.delivery')}</p>
      <MonthOrders month={month} />
    </>
  )
}

/** One month of the store. A month without a statement leads back to the wallet. */
export function StatementPage({ month }: { month: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const now = useNow()
  const store = useMyStore()
  const isRunning = month === monthOf(new Date(now).toISOString())
  const sales = useQuery({ ...mySalesQuery(client, month), enabled: isRunning })
  const statements = useQuery({ ...statementsQuery(client, store.id), enabled: !isRunning })
  const query = isRunning ? sales : statements
  const found = isRunning ? sales.data : statements.data?.find((statement) => statement.month === month)
  const back = () => void navigate({ to: '/merchant/store/wallet' })
  if (!isMonth(month) || (query.data && !found)) return <Navigate to="/merchant/store/wallet" replace />
  return (
    <DashboardPage title={t('merchant.statements.one', { month: formatMonth(`${month}-01`, now, locale) })} onBack={back}>
      <div className="flex flex-col gap-3 lg:max-w-3xl lg:gap-4">
        {found ? (
          <StatementView month={month} sales={found} isRunning={isRunning} />
        ) : query.isError ? (
          <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
        ) : (
          <Loading />
        )}
        {/* A phone has it in the header. */}
        {isWide && (
          <Button type="button" variant="secondary" className="self-start" onClick={back}>
            {t('common.back')}
          </Button>
        )}
      </div>
    </DashboardPage>
  )
}
