import { type OrderSummary, type OrderTab } from '@laffa/api'
import { formatDateTime, formatPhone, formatPrice, nameIn, timeAgo } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Phone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { orderState } from './order-state'

export function CallDriver({ driver, className }: { driver: NonNullable<OrderSummary['driver']>; className?: string }) {
  const { t } = useTranslation()
  if (!driver.phone) return null
  return (
    <a
      href={`tel:${driver.phone}`}
      aria-label={t('merchant.orders.callDriver', { name: driver.name })}
      className={cn(
        'flex h-11 shrink-0 items-center gap-2 rounded-full bg-teal-50 px-4 text-small font-semibold text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        className,
      )}
    >
      <Phone aria-hidden className="size-4" />
      <bdi dir="ltr">{formatPhone(driver.phone)}</bdi>
    </a>
  )
}

/** How long ago an order came. */
export function OrderAge({ order, now, className }: { order: OrderSummary; now: number; className?: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const ago = timeAgo(order.createdAt, now)
  return (
    <time dateTime={order.createdAt} className={cn('shrink-0 text-hint text-muted-foreground', className)}>
      {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDateTime(order.createdAt, locale)}
    </time>
  )
}

export function OrderCard({ order, tab, now }: { order: OrderSummary; tab: OrderTab; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { text, look } = orderState(t, order, now)
  // On its way out of the store, the driver is whom the merchant may have to call.
  const driver = tab === 'active' ? order.driver : null
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/merchant/orders/$orderId"
        params={{ orderId: order.id }}
        search={{ tab }}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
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
          <span className="text-hint text-muted-foreground">{t('merchant.orders.items', { count: order.itemCount })}</span>{' '}
          <span className="font-extrabold">{formatPrice(order.totalCents, locale)}</span>
        </span>
      </Link>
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
