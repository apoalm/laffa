import { driverOrdersQuery, drivingQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { refreshBootstrap } from '@laffa/web-core/lib/bootstrap-client'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useParams, useRouter } from '@tanstack/react-router'
import { Bike, CircleUserRound, ReceiptText, Wallet } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { isRefused } from '../shift/read-now'
import { ShiftProvider, useShift } from '../shift/shift'
import { ShiftBar, ShiftPill } from '../shift/shift-parts'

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

const Waiting = ({ children }: { children: ReactNode }) => (
  <main className="mx-auto w-full max-w-phone p-5 lg:max-w-none lg:p-6">{children}</main>
)

/** The dashboard once it is known what the driver has. */
function OpenDashboard({ profile, children }: { profile: SessionProfile; children: ReactNode }) {
  const { orders } = useShift()
  return (
    <DriverFrame profile={profile} mine={orders.length} status={<ShiftPill />}>
      <div className="flex flex-1 flex-col lg:h-full">
        <ShiftBar />
        <div className="flex flex-1 flex-col lg:block lg:min-h-0">{children}</div>
      </div>
    </DriverFrame>
  )
}

export function DriverShell({ profile, supportPhone, children }: { profile: SessionProfile; supportPhone: string | null; children: ReactNode }) {
  const client = useSupabase()
  const driving = useQuery(drivingQuery(client))
  const orders = useQuery(driverOrdersQuery(client, profile.id))
  // Suspended while the page was open. The page data knows which page is right now.
  const isOut = isRefused(driving.error)
  const queryClient = useQueryClient()
  const router = useRouter()
  useEffect(() => {
    if (isOut) void refreshBootstrap(queryClient).then(() => router.invalidate())
  }, [isOut, queryClient, router])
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
  const error = driving.error ?? orders.error
  return (
    <DriverFrame profile={profile}>
      <Waiting>
        {error ? (
          <LoadFailed
            error={error}
            isRetrying={driving.isFetching || orders.isFetching}
            onRetry={() => {
              void driving.refetch()
              void orders.refetch()
            }}
          />
        ) : (
          <Loading />
        )}
      </Waiting>
    </DriverFrame>
  )
}

/** What the server sends: it does not read the data of the dashboard. */
export const DriverSkeleton = ({ profile }: { profile: SessionProfile | null }) => (
  <DriverFrame profile={profile}>
    <Waiting>
      <Loading />
    </Waiting>
  </DriverFrame>
)
