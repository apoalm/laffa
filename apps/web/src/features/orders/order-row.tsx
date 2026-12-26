import type { MyOrderItem, MyOrderSummary } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDay, formatNumber, formatPrice, kilosText } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Repeat2 } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'

import { cartStoreName, ownName } from '../../lib/names'
import { StoreLogo } from '../browse/store-look'
import { useNow } from '../shell/use-now'
import { useOrderAgain } from './use-order-again'

const LOOKS = {
  pending: 'open', accepted: 'open', driver_assigned: 'open', picked_up: 'open', delivered: 'new', rejected: 'closed', cancelled: 'closed', failed: 'soldout',
} as const
/** The rest is a number. */
const NAMED = 2

function Items({ items }: { items: readonly MyOrderItem[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const comma = locale === 'ar' ? '، ' : ', '
  const amountOf = ({ pieces, grams }: MyOrderItem) =>
    grams !== null ? ` ${t('item.kilos', { amount: kilosText(grams) })}` : (pieces ?? 1) > 1 ? ` ×${formatNumber(pieces ?? 1, locale)}` : ''
  return (
    <p className="text-small text-muted-foreground wrap-anywhere">
      {items.slice(0, NAMED).map((item, index) => (
        <Fragment key={item.id}>
          {index > 0 && comma}
          <bdi>{ownName(locale, item)}</bdi>
          {amountOf(item)}
        </Fragment>
      ))}
      {items.length > NAMED && (
        <>
          {comma}
          <bdi dir="ltr">{t('orders.more', { count: items.length - NAMED })}</bdi>
        </>
      )}
    </p>
  )
}

/** Nothing for a store that customers do not see any more. */
export const canOrderAgain = (order: MyOrderSummary) => order.store !== null && (order.status === 'delivered' || order.status === 'cancelled')

export function OrderRow({ order }: { order: MyOrderSummary }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const again = useOrderAgain()
  const name = cartStoreName(locale, order)
  const days = cairoDaysAgo(order.createdAt, now)
  const when =
    days === 0
      ? t('orders.today', { time: formatClock(order.createdAt, locale) })
      : days === 1
        ? t('orders.yesterday')
        : formatDay(order.createdAt, now, locale)
  return (
    <li className="relative flex gap-3 rounded-xl bg-card p-4 shadow-sm">
      <StoreLogo store={{ name: order.storeName, nameEn: order.storeNameEn, logoPath: order.store?.logoPath ?? null }} section={order.store?.section} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link
            to="/orders/$orderId"
            params={{ orderId: order.id }}
            className="min-w-0 text-option font-extrabold wrap-anywhere outline-hidden after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-ring"
          >
            <bdi>{name}</bdi>
          </Link>
          <Badge variant={LOOKS[order.status]}>{t(`orders.state.${order.status}`)}</Badge>
        </div>
        <Items items={order.items} />
        <p className="text-small text-muted-foreground">
          {when} · <span className="font-extrabold text-foreground">{formatPrice(order.payment.cashCents, locale)}</span>
        </p>
        {canOrderAgain(order) && (
          <Button
            type="button"
            variant="secondary"
            aria-label={`${t('order.again')} ${name}`}
            loading={again.isPending}
            onClick={() => again.mutate(order)}
            className="relative mt-2 px-4 text-small"
          >
            {!again.isPending && <Repeat2 aria-hidden />}
            {t('order.again')}
          </Button>
        )}
      </div>
    </li>
  )
}
