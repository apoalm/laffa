import { myStoreQuery } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useParams } from '@tanstack/react-router'
import { BadgePercent, ReceiptText, Store, UtensilsCrossed } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { ReceptionProvider, useReception } from '../reception/reception'
import { LivePill, ReceptionBar } from '../reception/reception-parts'
import { MyStoreContext } from './my-store'

/** On a phone these take the whole screen, like what is open in a list. */
const WHOLE_PAGES = [
  '/merchant/categories', '/merchant/store/details', '/merchant/store/hours', '/merchant/store/account', '/merchant/store/wallet', '/merchant/store/reviews',
  '/merchant/store/wallet/add',
]

type MerchantFrameProps = {
  name?: string
  /** How many orders wait for an answer. */
  waiting?: number
  status?: ReactNode
  children: ReactNode
}

function MerchantFrame({ name, waiting = 0, status, children }: MerchantFrameProps) {
  const { t } = useTranslation()
  const isWholePage = useLocation({ select: ({ pathname }) => WHOLE_PAGES.includes(pathname) })
  const isOpen = Object.keys(useParams({ strict: false })).length > 0
  const items: NavItem[] = [
    {
      to: '/merchant/orders',
      label: t('merchant.nav.orders'),
      icon: ReceiptText,
      count: waiting,
      countLabel: t('merchant.nav.new', { count: waiting }),
    },
    { to: '/merchant/items', also: ['/merchant/categories'], label: t('merchant.nav.items'), icon: UtensilsCrossed },
    { to: '/merchant/offers', label: t('merchant.nav.offers'), icon: BadgePercent },
    { to: '/merchant/store', label: t('merchant.nav.store'), icon: Store },
  ]
  return (
    <DashboardFrame
      label={t('areas.merchant')}
      items={items}
      person={{ name, icon: Store }}
      status={status}
      isDetail={isWholePage || isOpen}
    >
      {children}
    </DashboardFrame>
  )
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto max-w-phone p-5 lg:max-w-none lg:p-6">{children}</main>
)

/** The dashboard once the store is known. New orders show up on each of its pages. */
function OpenDashboard({ name, children }: { name: string; children: ReactNode }) {
  const { newOrders } = useReception()
  return (
    <MerchantFrame name={name} waiting={newOrders.length} status={<LivePill />}>
      <div className="flex flex-1 flex-col lg:h-full">
        <ReceptionBar />
        <div className="flex flex-1 flex-col lg:block lg:min-h-0">{children}</div>
      </div>
    </MerchantFrame>
  )
}

export function MerchantShell({ userId, children }: { userId: string; children: ReactNode }) {
  const store = useQuery(myStoreQuery(useSupabase(), userId))
  if (store.data) {
    return (
      <MyStoreContext value={store.data}>
        <ReceptionProvider storeId={store.data.id}>
          <OpenDashboard name={store.data.name}>{children}</OpenDashboard>
        </ReceptionProvider>
      </MyStoreContext>
    )
  }
  return (
    <MerchantFrame>
      <Waiting>
        {store.isError ? (
          <LoadFailed error={store.error} isRetrying={store.isFetching} onRetry={() => void store.refetch()} />
        ) : (
          <Loading />
        )}
      </Waiting>
    </MerchantFrame>
  )
}

/** What the server sends: it does not read the data of the dashboard. */
export const MerchantSkeleton = () => (
  <MerchantFrame>
    <Waiting>
      <Loading />
    </Waiting>
  </MerchantFrame>
)
