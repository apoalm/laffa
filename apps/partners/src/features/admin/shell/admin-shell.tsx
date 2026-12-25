import { waitingCountQuery } from '@laffa/api'
import { formatNumber, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, type LinkProps, useLocation, useParams } from '@tanstack/react-router'
import { Ellipsis, GalleryHorizontalEnd, LayoutGrid, type LucideIcon, MapPin, Settings, ShieldCheck, UserCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Loading } from '../../../components/loading'

type Item = {
  to: LinkProps['to']
  /** Other paths that belong to it. */
  also?: readonly string[]
  name: 'partners' | 'places' | 'sections' | 'banners' | 'settings' | 'more'
  icon: LucideIcon
  /** A phone has room for four, and the rest is under "more". */
  only?: 'phone' | 'wide'
}
const ITEMS: Item[] = [
  { to: '/admin/partners', name: 'partners', icon: UserCheck },
  { to: '/admin/places', name: 'places', icon: MapPin },
  { to: '/admin/sections', also: ['/admin/trades'], name: 'sections', icon: LayoutGrid },
  { to: '/admin/banners', name: 'banners', icon: GalleryHorizontalEnd, only: 'wide' },
  { to: '/admin/settings', name: 'settings', icon: Settings, only: 'wide' },
  { to: '/admin/more', also: ['/admin/banners', '/admin/settings'], name: 'more', icon: Ellipsis, only: 'phone' },
]

function NavItem({ to, also = [], name, icon: Icon, only, waiting }: Item & { waiting: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isAlso = useLocation({ select: ({ pathname }) => also.some((path) => pathname.startsWith(path)) })
  return (
    <li className={cn(only === 'phone' && 'lg:hidden', only === 'wide' && 'max-lg:hidden')}>
      <Link
        to={to}
        activeOptions={{ includeSearch: false }}
        aria-current={isAlso ? 'page' : undefined}
        className={cn(
          'group relative flex h-14 flex-col items-center justify-center gap-0.5 text-caption text-muted-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:font-extrabold aria-[current=page]:text-foreground',
          'lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-body lg:font-semibold lg:aria-[current=page]:bg-navy-50',
        )}
      >
        <span
          aria-hidden
          className="absolute inset-y-3 start-0 hidden w-0.75 rounded-full bg-orange-500 lg:group-aria-[current=page]:block"
        />
        <Icon aria-hidden className="size-6 shrink-0 group-aria-[current=page]:fill-navy-100 lg:size-5 lg:group-aria-[current=page]:fill-none" />
        {name === 'sections' ? (
          <>
            <span className="lg:hidden">{t('admin.nav.sectionsShort')}</span>
            <span className="max-lg:hidden">{t('admin.nav.sections')}</span>
          </>
        ) : (
          t(`admin.nav.${name}`)
        )}
        {name === 'partners' && waiting > 0 && (
          <span className="absolute start-1/2 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border border-white bg-primary px-1 text-caption text-white lg:static lg:ms-auto lg:h-6 lg:min-w-6">
            <span aria-hidden>{formatNumber(waiting, locale)}</span>
            <span className="sr-only">{t('admin.nav.waiting', { count: waiting })}</span>
          </span>
        )}
      </Link>
    </li>
  )
}

type AdminFrameProps = { profile: SessionProfile | null; waiting: number; children: ReactNode }

/** The bar at the bottom of a phone is the column at the side of a wide screen. */
function AdminFrame({ profile, waiting, children }: AdminFrameProps) {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  // On a phone, what is open in a list takes the whole screen, with its own buttons at the bottom.
  const isDetail = Object.keys(useParams({ strict: false })).length > 0
  return (
    <div className="lg:flex">
      <div
        className={cn(
          'fixed inset-x-0 bottom-0 z-30 border-t bg-card lg:static lg:flex lg:h-dvh lg:w-58 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-e lg:border-t-0 lg:px-3 lg:py-5',
          isDetail && 'max-lg:hidden',
        )}
      >
        <p className="hidden px-3 pb-3 text-wordmark lg:block">{t('common.wordmark')}</p>
        <nav aria-label={t('areas.admin')}>
          <ul className="mx-auto grid max-w-phone grid-cols-4 lg:flex lg:flex-col lg:gap-1">
            {ITEMS.map((item) => (
              <NavItem key={item.name} {...item} waiting={waiting} />
            ))}
          </ul>
        </nav>
        <div className="mt-auto hidden flex-col gap-2 border-t border-sand-200 pt-3 lg:flex">
          <div className="flex items-center gap-2 px-1">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-navy-50 text-navy-600">
              <ShieldCheck aria-hidden className="size-5" />
            </span>
            <span className="min-w-0 flex-1 text-small font-extrabold wrap-anywhere">
              <bdi>{profile?.fullName}</bdi>
            </span>
            <LanguageButton />
          </div>
          <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('account.signOut')}
          </Button>
        </div>
      </div>
      <div className={cn('min-w-0 flex-1', !isDetail && 'max-lg:pb-14')}>{children}</div>
    </div>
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
