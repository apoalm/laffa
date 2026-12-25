import { waitingCountQuery } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { BadgePercent, Ellipsis, GalleryHorizontalEnd, LayoutGrid, MapPin, Settings, ShieldCheck, UserCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Loading } from '@laffa/web-core/components/loading'
import { DashboardFrame, type NavItem } from '../../dashboard/frame'

type AdminFrameProps = { profile: SessionProfile | null; waiting: number; children: ReactNode }

function AdminFrame({ profile, waiting, children }: AdminFrameProps) {
  const { t } = useTranslation()
  const items: NavItem[] = [
    {
      to: '/admin/partners',
      label: t('admin.nav.partners'),
      icon: UserCheck,
      count: waiting,
      countLabel: t('admin.nav.waiting', { count: waiting }),
    },
    { to: '/admin/places', label: t('admin.nav.places'), icon: MapPin },
    {
      to: '/admin/sections',
      also: ['/admin/trades'],
      label: t('admin.nav.sections'),
      shortLabel: t('admin.nav.sectionsShort'),
      icon: LayoutGrid,
    },
    { to: '/admin/offers', label: t('admin.nav.offers'), icon: BadgePercent, only: 'wide' },
    { to: '/admin/banners', label: t('admin.nav.banners'), icon: GalleryHorizontalEnd, only: 'wide' },
    { to: '/admin/settings', label: t('admin.nav.settings'), icon: Settings, only: 'wide' },
    // What has no room in the bar of a phone.
    { to: '/admin/more', also: ['/admin/offers', '/admin/banners', '/admin/settings'], label: t('admin.nav.more'), icon: Ellipsis, only: 'phone' },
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

export function AdminShell(props: Omit<AdminFrameProps, 'waiting'>) {
  const { data: waiting = 0 } = useQuery(waitingCountQuery(useSupabase()))
  return <AdminFrame {...props} waiting={waiting} />
}

/** What the server sends: it does not read the data of the dashboard. */
export function AdminSkeleton({ profile }: { profile: SessionProfile | null }) {
  return (
    <AdminFrame profile={profile} waiting={0}>
      <main className="mx-auto max-w-phone p-5 lg:max-w-none lg:p-6">
        <Loading />
      </main>
    </AdminFrame>
  )
}
