import { myStoreQuery } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useParams } from '@tanstack/react-router'
import { BadgePercent, ReceiptText, Store, UtensilsCrossed } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '../../../components/load-failed'
import { Loading } from '../../../components/loading'
import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { MyStoreContext } from './my-store'

/** On a phone these take the whole screen, like what is open in a list. */
const WHOLE_PAGES = ['/merchant/categories', '/merchant/store/details', '/merchant/store/hours', '/merchant/store/account']

type MerchantFrameProps = { name?: string; children: ReactNode }

function MerchantFrame({ name, children }: MerchantFrameProps) {
  const { t } = useTranslation()
  const isWholePage = useLocation({ select: ({ pathname }) => WHOLE_PAGES.includes(pathname) })
  const isOpen = Object.keys(useParams({ strict: false })).length > 0
  const items: NavItem[] = [
    { to: '/merchant/orders', label: t('merchant.nav.orders'), icon: ReceiptText },
    { to: '/merchant/items', also: ['/merchant/categories'], label: t('merchant.nav.items'), icon: UtensilsCrossed },
    { to: '/merchant/offers', label: t('merchant.nav.offers'), icon: BadgePercent },
    { to: '/merchant/store', label: t('merchant.nav.store'), icon: Store },
  ]
  return (
    <DashboardFrame label={t('areas.merchant')} items={items} person={{ name, icon: Store }} isDetail={isWholePage || isOpen}>
      {children}
    </DashboardFrame>
  )
}

const Waiting = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto max-w-phone p-5 lg:max-w-none lg:p-6">{children}</main>
)

export function MerchantShell({ userId, children }: { userId: string; children: ReactNode }) {
  const store = useQuery(myStoreQuery(useSupabase(), userId))
  return (
    <MerchantFrame name={store.data?.name}>
      {store.data ? (
        <MyStoreContext value={store.data}>{children}</MyStoreContext>
      ) : (
        <Waiting>
          {store.isError ? (
            <LoadFailed error={store.error} isRetrying={store.isFetching} onRetry={() => void store.refetch()} />
          ) : (
            <Loading />
          )}
        </Waiting>
      )}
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
