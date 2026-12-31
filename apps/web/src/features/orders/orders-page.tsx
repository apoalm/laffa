import { type MyOrderRow, myOrdersQuery, myPastOrdersQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClientOnly, Link } from '@tanstack/react-router'
import { ClipboardList } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { settleSent } from '../cart/sent-request'
import { ServiceRow } from '../services/service-row'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { OrderRow, PrescriptionRow } from './order-row'
import { useLiveOrders } from './use-live-orders'

function Part({ title, orders, children }: { title: string; orders: readonly MyOrderRow[]; children?: ReactNode }) {
  const titleId = useId()
  if (orders.length === 0) return null
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-body font-extrabold text-muted-foreground">
        {title}
      </h2>
      <ul className="grid gap-3 lg:grid-cols-2 lg:items-start">
        {orders.map((row) => {
          if (row.kind === 'service') return <ServiceRow key={row.id} service={row} />
          return row.kind === 'order' ? <OrderRow key={row.id} order={row} /> : <PrescriptionRow key={row.id} prescription={row} />
        })}
      </ul>
      {children}
    </section>
  )
}

const Middle = ({ children }: { children: ReactNode }) => <div className="flex flex-1 flex-col justify-center">{children}</div>

function OrderLists({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const current = useQuery(myOrdersQuery(client, userId))
  const pastQuery = myPastOrdersQuery(client, userId)
  const past = useInfiniteQuery(pastQuery)
  useLiveOrders(userId, (current.data?.length ?? 0) > 0)

  // What left the first list belongs to the second one, which nobody asks about otherwise.
  const ids = current.data?.map(({ id }) => id).join(' ')
  const lastIds = useRef(ids)
  const pastKey = useRef(pastQuery.queryKey)
  useEffect(() => {
    if (lastIds.current !== undefined && lastIds.current !== ids) void queryClient.invalidateQueries({ queryKey: pastKey.current })
    lastIds.current = ids
  }, [ids, queryClient])

  useEffect(() => {
    settleSent(userId, [...(current.data ?? []), ...(past.data?.pages.flat() ?? [])].filter((row) => row.kind === 'order'))
  }, [userId, current.data, past.data])

  if (!current.data || !past.data) {
    const failed = [current, past].find((query) => query.isError && !query.data)
    if (!failed) return <Loading />
    const retry = () => [current, past].forEach((query) => query.isError && void query.refetch())
    return <LoadFailed error={failed.error} isRetrying={current.isFetching || past.isFetching} onRetry={retry} />
  }
  // It may have moved between the two answers.
  const open = new Set(current.data.map(({ id }) => id))
  const over = past.data.pages.flat().filter(({ id }) => !open.has(id))
  if (open.size + over.length === 0) {
    return (
      <Middle>
        <EmptyState
          icon={ClipboardList}
          title={t('orders.empty')}
          description={t('orders.emptyBody')}
        />
      </Middle>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <Part title={t('orders.current')} orders={current.data} />
      <Part title={t('orders.past')} orders={over}>
        {past.hasNextPage && (
          <Button type="button" variant="secondary" block loading={past.isFetchingNextPage} onClick={() => void past.fetchNextPage()} className="lg:w-auto lg:self-center">
            {t('common.loadMore')}
          </Button>
        )}
      </Part>
    </div>
  )
}

/** `userId` is null for a guest. */
export function OrdersPage({ userId }: { userId: string | null }) {
  const { t } = useTranslation()
  return (
    <ShopShell header={<TitleBar title={t('orders.title')} />} className="flex flex-col">
      {userId ? (
        <ClientOnly fallback={<Loading />}>
          <OrderLists userId={userId} />
        </ClientOnly>
      ) : (
        <Middle>
          <EmptyState
            icon={ClipboardList}
            title={t('orders.guest')}
            description={t('orders.guestBody')}
            action={
              <Button asChild>
                <Link to="/login" search={{ redirect: '/orders' }}>
                  {t('account.guest.signIn')}
                </Link>
              </Button>
            }
          />
        </Middle>
      )}
    </ShopShell>
  )
}
