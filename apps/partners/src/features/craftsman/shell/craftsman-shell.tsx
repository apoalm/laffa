import { craftingQuery, craftJobsQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useLocation, useParams } from '@tanstack/react-router'
import { CircleUserRound, ClipboardList, Star, Wallet, Wrench } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { DashboardFrame, type NavItem } from '../../dashboard/frame'
import { isRefused } from '../../dashboard/read-now'
import { useLeaveIf, WaitingPage } from '../../dashboard/waiting'
import { CraftShiftProvider, useCraftShift } from '../shift/shift'
import { CraftShiftBar, CraftShiftPill } from '../shift/shift-parts'
import { SubscriptionNotice } from '../subscription-notice'

type CraftsmanFrameProps = {
  profile: SessionProfile | null
  /** How many requests are with the craftsman. */
  mine?: number
  status?: ReactNode
  children: ReactNode
}

function CraftsmanFrame({ profile, mine = 0, status, children }: CraftsmanFrameProps) {
  const { t } = useTranslation()
  const isOpen = Object.keys(useParams({ strict: false })).length > 0
  // A form that is a page of its own takes the whole screen of a phone, like a request.
  const isForm = useLocation({ select: ({ pathname }) => pathname === '/craftsman/wallet/add' })
  const items: NavItem[] = [
    { to: '/craftsman/requests', label: t('craftsman.nav.requests'), icon: ClipboardList, count: mine, countLabel: t('craftsman.nav.mine', { count: mine }) },
    { to: '/craftsman/wallet', label: t('craftsman.nav.wallet'), icon: Wallet },
    { to: '/craftsman/reviews', label: t('craftsman.nav.reviews'), icon: Star },
    { to: '/craftsman/account', label: t('craftsman.nav.account'), icon: CircleUserRound },
  ]
  return (
    <DashboardFrame label={t('areas.craftsman')} items={items} person={{ name: profile?.fullName, icon: Wrench }} status={status} isDetail={isOpen || isForm}>
      {children}
    </DashboardFrame>
  )
}

/** The dashboard once it is known what the craftsman has. */
function OpenDashboard({ profile, children }: { profile: SessionProfile; children: ReactNode }) {
  const { jobs } = useCraftShift()
  return (
    <CraftsmanFrame profile={profile} mine={jobs.length} status={<CraftShiftPill />}>
      <div className="flex flex-1 flex-col lg:h-full">
        <CraftShiftBar />
        <SubscriptionNotice />
        <div className="flex flex-1 flex-col lg:block lg:min-h-0">{children}</div>
      </div>
    </CraftsmanFrame>
  )
}

export function CraftsmanShell({ profile, supportPhone, children }: { profile: SessionProfile; supportPhone: string | null; children: ReactNode }) {
  const client = useSupabase()
  const crafting = useQuery(craftingQuery(client))
  const jobs = useQuery(craftJobsQuery(client, profile.id))
  const isOut = isRefused(crafting.error)
  useLeaveIf(isOut)
  if (crafting.data && jobs.data) {
    return (
      <CraftShiftProvider
        userId={profile.id}
        supportPhone={supportPhone}
        crafting={crafting.data}
        jobs={jobs.data}
        readAt={jobs.dataUpdatedAt}
        isOffline={(crafting.isError && !isOut) || jobs.isError}
      >
        <OpenDashboard profile={profile}>{children}</OpenDashboard>
      </CraftShiftProvider>
    )
  }
  return (
    <CraftsmanFrame profile={profile}>
      <WaitingPage readings={[crafting, jobs]} />
    </CraftsmanFrame>
  )
}

/** What the server sends: it does not read the data of the dashboard. */
export const CraftsmanSkeleton = ({ profile }: { profile: SessionProfile | null }) => (
  <CraftsmanFrame profile={profile}>
    <WaitingPage />
  </CraftsmanFrame>
)
