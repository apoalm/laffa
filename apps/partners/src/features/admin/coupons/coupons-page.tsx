import { type AdminCoupon, couponsQuery, couponState } from '@laffa/api'
import { couponText, joinList } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus, TicketPercent } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Split } from '../../dashboard/split'
import { STATE_LOOKS, useUsedText } from './coupon-look'

function CouponRow({ coupon, now }: { coupon: AdminCoupon; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const usedText = useUsedText()
  const state = couponState(coupon, now)
  return (
    <li>
      <Link
        to="/admin/coupons/$couponId"
        params={{ couponId: String(coupon.id) }}
        className="block rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <span className="flex items-start justify-between gap-2">
          <bdi dir="ltr" className="min-w-0 font-extrabold wrap-anywhere">
            {coupon.code}
          </bdi>{' '}
          <Badge variant={STATE_LOOKS[state]}>{t(`admin.coupons.state.${state}`)}</Badge>
        </span>{' '}
        <span className="block text-small text-muted-foreground">
          {joinList(locale, [couponText(t, locale, coupon), ...(coupon.first_order_only ? [t('admin.coupons.first')] : [])])}
        </span>{' '}
        <span className="block text-small text-muted-foreground">{usedText(coupon)}</span>
      </Link>
    </li>
  )
}

/** What Laffa gives customers. `detail` is the one that is open, if any. */
export function CouponsPage({ detail }: { detail: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const coupons = useQuery(couponsQuery(useSupabase()))
  const add = () => void navigate({ to: '/admin/coupons/$couponId', params: { couponId: 'new' } })
  const isEmpty = coupons.data?.length === 0
  return (
    <Split
      title={t('admin.nav.coupons')}
      onBack={() => void navigate({ to: '/admin/more' })}
      action={
        isWide && (
          <Button variant="secondary" onClick={add}>
            <Plus aria-hidden />
            {t('admin.coupons.new')}
          </Button>
        )
      }
      headerAction={
        <Button variant="ghost" size="icon" aria-label={t('admin.coupons.new')} onClick={add}>
          <Plus aria-hidden />
        </Button>
      }
      list={
        isEmpty ? (
          <div className="py-8">
            <EmptyState icon={TicketPercent} tone="navy" title={t('admin.coupons.empty')} />
          </div>
        ) : coupons.data ? (
          <ul className="flex flex-col gap-3">
            {coupons.data.map((coupon) => (
              <CouponRow key={coupon.id} coupon={coupon} now={coupons.dataUpdatedAt} />
            ))}
          </ul>
        ) : coupons.isError ? (
          <LoadFailed error={coupons.error} isRetrying={coupons.isFetching} onRetry={() => void coupons.refetch()} />
        ) : (
          <Loading />
        )
      }
      // Next to the list, it would only say once more that nothing has loaded.
      detail={isWide && !coupons.data ? null : detail}
      empty={coupons.data && !isEmpty ? t('errors.choice_required') : undefined}
    />
  )
}
