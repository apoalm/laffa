import { ADMIN_ORDERS_KEY, openComplaintsQuery, subscriptionCountsQuery, waitingCountQuery, waitingTopupsQuery, watchAllOrders } from '@laffa/api'
import { joinList, type SessionProfile } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { BadgePercent, Ellipsis, GalleryHorizontalEnd, Gift, LayoutGrid, MapPin, MessageSquareWarning, ReceiptText, RefreshCw, Settings, ShieldCheck, TicketPercent, UserCheck, Wallet } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { Loading } from '@laffa/web-core/components/loading'
import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { useOpenOrders } from '../orders/use-open-orders'

type AdminFrameProps = {
  profile: SessionProfile | null
  /** Orders that are stuck. */
  stuck: number
  /** People who asked to work with Laffa. */
  waiting: number
  /** Transfers of partners that nobody has looked at. */
  topups: number
  /** Problems with orders that nobody has answered. */
  complaints: number
  /** Subscriptions of craftsmen that end without enough money, or have just stopped. */
  subscriptions: number
  children: ReactNode
}

function AdminFrame({ profile, stuck, waiting, topups, complaints, subscriptions, children }: AdminFrameProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const problems = { count: complaints, countLabel: t('admin.complaints.waiting', { count: complaints }) }
  const ending = { count: subscriptions, countLabel: t('admin.subscriptions.waiting', { count: subscriptions }) }
  const inMore = [problems, ending].filter(({ count }) => count > 0)
  const items: NavItem[] = [
    {
      to: '/admin/orders',
      label: t('admin.nav.orders'),
      icon: ReceiptText,
      count: stuck,
      countLabel: t('admin.orders.waiting', { count: stuck }),
    },
    {
      to: '/admin/partners',
      label: t('admin.nav.partners'),
      icon: UserCheck,
      count: waiting,
      countLabel: t('admin.nav.waiting', { count: waiting }),
    },
    {
      to: '/admin/money',
      label: t('admin.nav.money'),
      icon: Wallet,
      count: topups,
      countLabel: t('admin.money.waiting', { count: topups }),
    },
    { to: '/admin/complaints', label: t('admin.nav.complaints'), icon: MessageSquareWarning, only: 'wide', ...problems },
    { to: '/admin/coupons', label: t('admin.nav.coupons'), icon: TicketPercent, only: 'wide' },
    { to: '/admin/rewards', label: t('admin.nav.rewards'), icon: Gift, only: 'wide' },
    { to: '/admin/places', label: t('admin.nav.places'), icon: MapPin, only: 'wide' },
    {
      to: '/admin/sections',
      also: ['/admin/trades'],
      label: t('admin.nav.sections'),
      icon: LayoutGrid,
      only: 'wide',
    },
    { to: '/admin/subscriptions', label: t('admin.nav.subscriptions'), icon: RefreshCw, only: 'wide', ...ending },
    { to: '/admin/offers', label: t('admin.nav.offers'), icon: BadgePercent, only: 'wide' },
    { to: '/admin/banners', label: t('admin.nav.banners'), icon: GalleryHorizontalEnd, only: 'wide' },
    { to: '/admin/settings', label: t('admin.nav.settings'), icon: Settings, only: 'wide' },
    // What has no room in the bar of a phone.
    {
      to: '/admin/more',
      also: ['/admin/complaints', '/admin/coupons', '/admin/rewards', '/admin/places', '/admin/sections', '/admin/trades', '/admin/subscriptions', '/admin/offers', '/admin/banners', '/admin/settings'],
      label: t('admin.nav.more'),
      icon: Ellipsis,
      only: 'phone',
      count: complaints + subscriptions,
      countLabel: joinList(locale, inMore.map(({ countLabel }) => countLabel)),
    },
  ]
  return (
    <DashboardFrame
      label={t('areas.admin')}
      items={items}
      person={{ name: profile?.fullName, icon: ShieldCheck }}
      isDetail={Object.keys(useParams({ strict: false })).length > 0}
    >
      {children}
    </DashboardFrame>
  )
}

export function AdminShell(props: Omit<AdminFrameProps, 'stuck' | 'waiting' | 'topups' | 'complaints' | 'subscriptions'>) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: waiting = 0 } = useQuery(waitingCountQuery(client))
  const { data: topups = 0 } = useQuery(waitingTopupsQuery(client))
  const { data: complaints = [] } = useQuery(openComplaintsQuery(client))
  const { data: subscriptions } = useQuery(subscriptionCountsQuery(client))
  const { stuck } = useOpenOrders()
  // Here and not on the page of the orders: the number in the navigation is for every page.
  useEffect(() => watchAllOrders(client, () => void queryClient.invalidateQueries({ queryKey: ADMIN_ORDERS_KEY })), [client, queryClient])
  return <AdminFrame {...props} stuck={stuck?.length ?? 0} waiting={waiting} topups={topups} complaints={complaints.length} subscriptions={subscriptions?.follow ?? 0} />
}

/** What the server sends: it does not read the data of the dashboard. */
export function AdminSkeleton({ profile }: { profile: SessionProfile | null }) {
  return (
    <AdminFrame profile={profile} stuck={0} waiting={0} topups={0} complaints={0} subscriptions={0}>
      <main className="mx-auto max-w-phone p-5 lg:max-w-none lg:p-6">
        <Loading />
      </main>
    </AdminFrame>
  )
}
