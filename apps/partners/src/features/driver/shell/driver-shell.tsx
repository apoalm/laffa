import { driverOrdersQuery, drivingQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useParams } from '@tanstack/react-router'
import { Bike, CircleUserRound, ReceiptText, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { isRefused } from '../../dashboard/read-now'
import { useLeaveIf, WaitingPage } from '../../dashboard/waiting'
import { ShiftProvider, useShift } from '../shift/shift'
import { DriverShiftBar, DriverShiftPill } from '../shift/shift-parts'

type DriverFrameProps = {
  profile: SessionProfile | null
  /** How many orders are with the driver. */
  mine?: number
  status?: ReactNode
  children: ReactNode
}

function DriverFrame({ profile, mine = 0, status, children }: DriverFrameProps) {
  const { t } = useTranslation()
  const isOpen = Object.keys(useParams({ strict: false })).length > 0
  // A form that is a page of its own takes the whole screen of a phone, like an order.
  const isForm = useLocation({ select: ({ pathname }) => pathname === '/driver/wallet/add' })
  const items: NavItem[] = [
    { to: '/driver/orders', label: t('driver.nav.orders'), icon: ReceiptText, count: mine, countLabel: t('driver.nav.mine', { count: mine }) },
    { to: '/driver/wallet', label: t('driver.nav.wallet'), icon: Wallet },
    { to: '/driver/account', label: t('driver.nav.account'), icon: CircleUserRound },
  ]
  return (
    <DashboardFrame label={t('areas.driver')} items={items} person={{ name: profile?.fullName, icon: Bike }} status={status} isDetail={isOpen || isForm}>
      {children}
    </DashboardFrame>
  )
}

/** The dashboard once it is known what the driver has. */
function OpenDashboard({ profile, children }: { profile: SessionProfile; children: ReactNode }) {
  const { orders } = useShift()
  return (
    <DriverFrame profile={profile} mine={orders.length} status={<DriverShiftPill />}>
      <div className="flex flex-1 flex-col lg:h-full">
        <DriverShiftBar />
        <div className="flex flex-1 flex-col lg:block lg:min-h-0">{children}</div>
      </div>
    </DriverFrame>
  )
}

export function DriverShell({ profile, supportPhone, children }: { profile: SessionProfile; supportPhone: string | null; children: ReactNode }) {
  const client = useSupabase()
  const driving = useQuery(drivingQuery(client))
  const orders = useQuery(driverOrdersQuery(client, profile.id))
  const isOut = isRefused(driving.error)
  useLeaveIf(isOut)
  if (driving.data && orders.data) {
    return (
      <ShiftProvider
        userId={profile.id}
        supportPhone={supportPhone}
        driving={driving.data}
        orders={orders.data}
        readAt={orders.dataUpdatedAt}
        isOffline={(driving.isError && !isOut) || orders.isError}
      >
        <OpenDashboard profile={profile}>{children}</OpenDashboard>
      </ShiftProvider>
    )
  }
  return (
    <DriverFrame profile={profile}>
      <WaitingPage readings={[driving, orders]} />
    </DriverFrame>
  )
}

/** What the server sends: it does not read the data of the dashboard. */
export const DriverSkeleton = ({ profile }: { profile: SessionProfile | null }) => (
  <DriverFrame profile={profile}>
    <WaitingPage />
  </DriverFrame>
)
