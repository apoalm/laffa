import { type Banner, bannersQuery, bannerState, type Governorate, placesQuery } from '@laffa/api'
import { cairoDayStart, cairoLastDayOf, formatDate, joinList, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { BannerSlide } from '@laffa/ui/components/banner-slide'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { GalleryHorizontalEnd, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { imageUrl } from '../../../env'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Split } from '../../dashboard/split'

const STATE_LOOKS = { running: 'open', scheduled: 'rx', ended: 'closed', off: 'closed' } as const

function BannerRow({ banner, places, now }: { banner: Banner; places: Governorate[]; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const state = bannerState(banner, now)
  const center = places.flatMap(({ centers }) => centers).find(({ id }) => id === banner.center_id)
  const where = banner.center_id === null ? t('admin.banners.everywhere') : center && nameIn(locale, center)
  const until = banner.ends_at && t('admin.banners.until', { date: formatDate(cairoDayStart(cairoLastDayOf(banner.ends_at)), locale) })
  return (
    <li>
      <Link
        to="/admin/banners/$bannerId"
        params={{ bannerId: String(banner.id) }}
        className="flex items-center gap-3 rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <span className="w-36 shrink-0">
          <BannerSlide
            size="sm"
            color={banner.color}
            title={locale === 'ar' ? banner.title_ar : banner.title_en}
            icon={banner.icon}
            imageUrl={banner.image_path && imageUrl(banner.image_path)}
          />
        </span>{' '}
        <span className="flex min-w-0 flex-col items-start gap-1">
          <Badge variant={STATE_LOOKS[state]}>
            {state === 'scheduled' ? t('admin.banners.state.scheduled', { date: formatDate(banner.starts_at, locale) }) : t(`admin.banners.state.${state}`)}
          </Badge>{' '}
          <span className="text-hint text-muted-foreground">
            {joinList(locale, [where, until].filter((part) => typeof part === 'string'))}
          </span>
        </span>
      </Link>
    </li>
  )
}

/** The slides of the home page, in their order. `detail` is the one that is open, if any. */
export function BannersPage({ detail }: { detail: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const client = useSupabase()
  const banners = useQuery(bannersQuery(client))
  // Only for the names of the centers, so the list does not wait for them.
  const { data: places = [] } = useQuery(placesQuery(client))
  const add = () => void navigate({ to: '/admin/banners/$bannerId', params: { bannerId: 'new' } })

  const isEmpty = banners.data?.length === 0
  return (
    <Split
      title={t('admin.nav.banners')}
      onBack={() => void navigate({ to: '/admin/more' })}
      action={
        isWide && (
          <Button variant="secondary" onClick={add}>
            <Plus aria-hidden />
            {t('admin.banners.add')}
          </Button>
        )
      }
      headerAction={
        <Button variant="ghost" size="icon" aria-label={t('admin.banners.add')} onClick={add}>
          <Plus aria-hidden />
        </Button>
      }
      list={
        isEmpty ? (
          <div className="py-8">
            <EmptyState
              icon={GalleryHorizontalEnd}
              tone="navy"
              title={t('admin.banners.empty')}
              description={t('admin.banners.emptyBody')}
            />
          </div>
        ) : banners.data ? (
          <ul className="flex flex-col gap-3">
            {banners.data.map((banner) => (
              <BannerRow key={banner.id} banner={banner} places={places} now={banners.dataUpdatedAt} />
            ))}
          </ul>
        ) : banners.isError ? (
          <LoadFailed error={banners.error} isRetrying={banners.isFetching} onRetry={() => void banners.refetch()} />
        ) : (
          <Loading />
        )
      }
      // Next to the list, it would only say once more that nothing has loaded.
      detail={isWide && !banners.data ? null : detail}
      empty={banners.data && !isEmpty ? t('admin.banners.pick') : undefined}
    />
  )
}
