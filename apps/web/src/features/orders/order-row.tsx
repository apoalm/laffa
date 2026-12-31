import type { MyOrderItem, MyOrderSummary, MyPrescription } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDay, formatNumber, formatPrice, kilosText } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Repeat2 } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { cartStoreName, ownName } from '../../lib/names'
import { StoreLogo } from '../browse/store-look'
import { SendAgainLink } from '../prescription/send-again'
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

const isEnded = (order: MyOrderSummary) => order.status === 'delivered' || order.status === 'cancelled'
/** Nothing for a store that customers do not see any more. What a pharmacist wrote is in no menu, and is not ordered again. */
export const canOrderAgain = (order: MyOrderSummary) => order.store !== null && isEnded(order) && !order.isFromPrescription
export const canSendAgain = (order: MyOrderSummary) => order.isFromPrescription && isEnded(order)

/** When it was, in as few words as there are. */
export function useDayOf(iso: string) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const days = cairoDaysAgo(iso, now)
  if (days === 0) return t('orders.today', { time: formatClock(iso, locale) })
  return days === 1 ? t('orders.yesterday') : formatDay(iso, now, locale)
}

type RowProps = { id: string; picture: ReactNode; name: string; badge: ReactNode; /** What was written since the last look. */ unread?: number; children: ReactNode }

/** What the pharmacy wrote since the last look. */
function Unread({ count }: { count: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (count === 0) return null
  return (
    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1 text-caption text-white">
      <span aria-hidden>{formatNumber(count, locale)}</span>
      <span className="sr-only">{t('chat.unread', { count })}</span>
    </span>
  )
}

/** A line of the list, which leads to the page of the whole. */
export function Row({ id, picture, name, badge, unread = 0, children }: RowProps) {
  return (
    <li className="relative flex gap-3 rounded-xl bg-card p-4 shadow-sm">
      {picture}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <Link
            to="/orders/$orderId"
            params={{ orderId: id }}
            className="min-w-0 text-option font-extrabold wrap-anywhere outline-hidden after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-ring"
          >
            <bdi>{name}</bdi>
          </Link>
          <span className="flex shrink-0 items-center gap-1.5">
            {badge}
            <Unread count={unread} />
          </span>
        </div>
        {children}
      </div>
    </li>
  )
}

/** What a row says about its store. */
function useStoreRow(row: MyOrderSummary | MyPrescription) {
  const locale = useLocale()
  return {
    id: row.id,
    picture: <StoreLogo store={{ name: row.storeName, nameEn: row.storeNameEn, logoPath: row.store?.logoPath ?? null }} section={row.store?.section} size="sm" />,
    name: cartStoreName(locale, row),
    unread: row.unread,
  }
}

export function OrderRow({ order }: { order: MyOrderSummary }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const when = useDayOf(order.createdAt)
  const row = useStoreRow(order)
  const again = useOrderAgain()
  return (
    <Row {...row} badge={<Badge variant={LOOKS[order.status]}>{t(`orders.state.${order.status}`)}</Badge>}>
      <Items items={order.items} />
      <p className="text-small text-muted-foreground">
        {when} · <span className="font-extrabold text-foreground">{formatPrice(order.payment.cashCents, locale)}</span>
      </p>
      {canOrderAgain(order) && (
        <Button
          type="button"
          variant="secondary"
          aria-label={`${t('order.again')} ${cartStoreName(locale, order)}`}
          loading={again.isPending}
          onClick={() => again.mutate(order)}
          className="relative mt-2 px-4 text-small"
        >
          {!again.isPending && <Repeat2 aria-hidden />}
          {t('order.again')}
        </Button>
      )}
      {canSendAgain(order) && <SendAgainLink prescription={order} variant="secondary" isLabeled className="relative mt-2 px-4 text-small" />}
    </Row>
  )
}

/** A prescription that is no order yet, or never became one. */
export function PrescriptionRow({ prescription }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const when = useDayOf(prescription.createdAt)
  const row = useStoreRow(prescription)
  const { status, quotedAt } = prescription
  const isWaiting = status === 'pending' || status === 'quoted'
  return (
    <Row
      {...row}
      badge={
        <Badge variant={status === 'quoted' ? 'paused' : isWaiting ? 'open' : 'closed'}>
          {t(status === 'rejected' || status === 'cancelled' || status === 'accepted' ? `orders.state.${status}` : `orders.rx.${status === 'expired' && quotedAt === null ? 'abandoned' : status}`)}
        </Badge>
      }
    >
      <p className="text-small text-muted-foreground">{t('orders.rx.line')}</p>
      <p className="text-small text-muted-foreground">{when}</p>
      {status === 'expired' && <SendAgainLink prescription={prescription} variant="secondary" isLabeled className="relative mt-2 px-4 text-small" />}
    </Row>
  )
}
