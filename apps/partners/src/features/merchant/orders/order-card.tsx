import { type OrderSummary, type OrderTab, type PrescriptionRequest, quotedCents, type StoreWork } from '@laffa/api'
import { formatDateTime, formatNumber, formatPrice, nameIn, textDirection, timeAgo } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CallLink } from '../../orders/call-link'
import { orderState, requestState } from './order-state'

export function CallDriver({ driver, className }: { driver: NonNullable<OrderSummary['driver']>; className?: string }) {
  const { t } = useTranslation()
  if (!driver.phone) return null
  return (
    <CallLink phone={driver.phone} label={t('merchant.orders.callDriver', { name: driver.name })} className={className} />
  )
}

const CARD = 'rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800'

const CardLink = ({ id, tab, children }: { id: string; tab: OrderTab; children: ReactNode }) => (
  <Link
    to="/merchant/orders/$orderId"
    params={{ orderId: id }}
    search={{ tab }}
    activeOptions={{ includeSearch: false }}
    className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
  >
    {children}
  </Link>
)

/** How long ago it came. */
export function OrderAge({ order, now, className }: { order: Pick<StoreWork, 'createdAt'>; now: number; className?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ago = timeAgo(order.createdAt, now)
  return (
    <time dateTime={order.createdAt} className={cn('shrink-0 text-hint text-muted-foreground', className)}>
      {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDateTime(order.createdAt, locale)}
    </time>
  )
}

/** What the customer wrote since the store looked. */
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

/** A prescription that is no order yet. What it comes to is known once the pharmacist wrote it. */
function RequestCard({ request, tab, now }: { request: PrescriptionRequest; tab: OrderTab; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { text, look } = requestState(t, request, now)
  const cents = quotedCents(request.items)
  return (
    <li className={CARD}>
      <CardLink id={request.id} tab={tab}>
        <span className="flex items-center justify-between gap-2">
          <span className="font-extrabold">
            {t('merchant.rx.request')} <bdi>#{request.number}</bdi>
          </span>{' '}
          <Badge variant={look}>{text}</Badge>
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">
          <bdi>{request.customerName}</bdi> · {nameIn(locale, request.zone)}
        </span>{' '}
        {request.lastMessage && (
          <span className="flex items-center justify-between gap-2 text-hint text-muted-foreground">
            <span dir={textDirection(request.lastMessage.body ?? '')} className="min-w-0 truncate">
              {request.lastMessage.body ?? t('merchant.rx.chat.sentPhoto')}
            </span>{' '}
            <Unread count={request.unread} />
          </span>
        )}{' '}
        <span className="flex items-center justify-between gap-2">
          <OrderAge order={request} now={now} />
          {cents > 0 && <span className="font-extrabold">{formatPrice(cents, locale)}</span>}
        </span>
      </CardLink>
    </li>
  )
}

export const WorkCard = ({ work, ...props }: { work: StoreWork; tab: OrderTab; now: number }) =>
  work.kind === 'order' ? <OrderCard order={work} {...props} /> : <RequestCard request={work} {...props} />

function OrderCard({ order, tab, now }: { order: OrderSummary; tab: OrderTab; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { text, look } = orderState(t, order, now)
  // On its way out of the store, the driver is whom the merchant may have to call.
  const driver = tab === 'active' ? order.driver : null
  return (
    <li className={CARD}>
      <CardLink id={order.id} tab={tab}>
        <span className="flex items-center justify-between gap-2">
          <span className="font-extrabold">
            {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
          </span>{' '}
          <Badge variant={look}>{text}</Badge>
        </span>{' '}
        <span className="mt-1 flex items-start justify-between gap-2 text-hint text-muted-foreground">
          <span className="min-w-0 wrap-anywhere">
            <bdi>{order.customerName}</bdi> · {nameIn(locale, order.zone)}
          </span>{' '}
          <OrderAge order={order} now={now} />
        </span>{' '}
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-hint text-muted-foreground">
            {t('merchant.orders.items', { count: order.itemCount })} <Unread count={order.unread} />
          </span>{' '}
          <span className="font-extrabold">{formatPrice(order.totalCents, locale)}</span>
        </span>
      </CardLink>
      {driver && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-200 px-3 py-2">
          <p className="min-w-0 text-small">
            <span className="block font-extrabold wrap-anywhere">
              <bdi>{driver.name}</bdi>
            </span>
            <span className="text-hint text-muted-foreground">{t('merchant.orders.driver')}</span>
          </p>
          <CallDriver driver={driver} />
        </div>
      )}
    </li>
  )
}
