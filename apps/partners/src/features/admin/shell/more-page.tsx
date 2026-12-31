import { openComplaintsQuery, subscriptionCountsQuery } from '@laffa/api'
import { formatNumber, type SessionProfile } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { BadgePercent, ChevronRight, GalleryHorizontalEnd, Gift, LayoutGrid, MapPin, MessageSquareWarning, RefreshCw, Settings, ShieldCheck, TicketPercent } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DashboardPage } from '../../dashboard/page'
import { SignOutButton } from '../../dashboard/sign-out-button'

const LINKS = [
  { to: '/admin/complaints', name: 'complaints', icon: MessageSquareWarning },
  { to: '/admin/coupons', name: 'coupons', icon: TicketPercent },
  { to: '/admin/rewards', name: 'rewards', icon: Gift },
  { to: '/admin/places', name: 'places', icon: MapPin },
  { to: '/admin/sections', name: 'sections', icon: LayoutGrid },
  { to: '/admin/subscriptions', name: 'subscriptions', icon: RefreshCw },
  { to: '/admin/offers', name: 'offers', icon: BadgePercent },
  { to: '/admin/banners', name: 'banners', icon: GalleryHorizontalEnd },
  { to: '/admin/settings', name: 'settings', icon: Settings },
] as const

/** What has no room in the bar of a phone. */
export function MorePage({ profile }: { profile: SessionProfile | null }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const { data: complaints = [] } = useQuery(openComplaintsQuery(client))
  const { data: subscriptions } = useQuery(subscriptionCountsQuery(client))
  const counts: Partial<Record<(typeof LINKS)[number]['name'], { count: number; label: string }>> = {
    complaints: { count: complaints.length, label: t('admin.complaints.waiting', { count: complaints.length }) },
    subscriptions: { count: subscriptions?.follow ?? 0, label: t('admin.subscriptions.waiting', { count: subscriptions?.follow ?? 0 }) },
  }
  return (
    <DashboardPage title={t('admin.nav.more')}>
      <Card className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
          <ShieldCheck aria-hidden className="size-5" />
        </span>
        <h2 className="min-w-0 text-title font-extrabold wrap-anywhere">
          <bdi>{profile?.fullName}</bdi>
        </h2>
      </Card>
      <Card className="py-0">
        <ul className="divide-y divide-sand-200">
          {LINKS.map(({ to, name, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="flex h-14 items-center gap-3 font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <Icon aria-hidden className="size-5 text-navy-600" />
                <span className="min-w-0 flex-1">{t(`admin.nav.${name}`)}</span>
                {counts[name] && counts[name].count > 0 && (
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1 text-caption text-white">
                    <span aria-hidden>{formatNumber(counts[name].count, locale)}</span>
                    <span className="sr-only">{counts[name].label}</span>
                  </span>
                )}
                <ChevronRight aria-hidden className="size-5 text-muted-foreground rtl:-scale-x-100" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <SignOutButton variant="secondary" />
    </DashboardPage>
  )
}
