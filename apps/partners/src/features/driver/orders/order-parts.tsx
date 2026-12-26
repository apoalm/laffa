import type { DriverOrder } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Clock, MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AddressLines } from '../../orders/address-lines'
import { Box } from '../../orders/box'
import { CallLink } from '../../orders/call-link'
import { storeName } from '../../orders/route-text'
import { minutesUntil } from './order-state'

/** The two places of a delivery, and which one is next. */
export function Steps({ isAtCustomer }: { isAtCustomer: boolean }) {
  const { t } = useTranslation()
  const steps = [
    { label: t('driver.orders.stepStore'), isNow: !isAtCustomer, isFull: true },
    { label: t('driver.orders.stepCustomer'), isNow: isAtCustomer, isFull: isAtCustomer },
  ]
  return (
    <ol className="grid shrink-0 grid-cols-2 gap-1.5">
      {steps.map(({ label, isNow, isFull }) => (
        <li key={label} aria-current={isNow ? 'step' : undefined} className={cn('text-hint text-muted-foreground', isNow && 'font-extrabold text-foreground')}>
          <span aria-hidden className={cn('mb-1.5 block h-1 rounded-full bg-navy-100', isFull && 'bg-navy-800')} />
          {label}
        </li>
      ))}
    </ol>
  )
}

/** The cash of the next step, if there is any. */
export function PayBox({ title, hint, cents }: { title: string; hint: string; cents?: number }) {
  const locale = useLocale()
  return (
    <div data-pay className="flex shrink-0 items-center justify-between gap-3 rounded-xl bg-navy-800 px-4 py-3 text-white">
      <div className="min-w-0">
        <p className="font-extrabold">{title}</p>
        <p className="text-hint">{hint}</p>
      </div>
      {cents !== undefined && <p className="shrink-0 text-h3 text-yellow-300">{formatPrice(cents, locale)}</p>}
    </div>
  )
}

export function StoreBox({ order, now }: { order: DriverOrder; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const name = storeName(locale, order)
  const minutes = order.status === 'driver_assigned' && order.readyAt ? minutesUntil(order.readyAt, now) : undefined
  return (
    <Box>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-hint font-semibold text-muted-foreground">{t('driver.orders.store')}</p>
        {minutes !== undefined && (
          <Badge variant={minutes ? 'paused' : 'open'}>
            <Clock aria-hidden />
            {minutes ? t('driver.orders.readyIn', { count: minutes }) : t('driver.offers.ready')}
          </Badge>
        )}
      </div>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      <p className="text-small text-muted-foreground wrap-anywhere">
        <bdi>{order.store.address}</bdi>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CallLink phone={order.store.phone} label={t('driver.orders.callStore', { name })} className="lg:bg-card" />
      </div>
    </Box>
  )
}

export function CustomerBox({ order, contact }: { order: DriverOrder; contact: NonNullable<DriverOrder['contact']> }) {
  const { t } = useTranslation()
  const { location } = contact
  return (
    <Box>
      <p className="text-hint font-semibold text-muted-foreground">{t('driver.orders.customer')}</p>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{order.customerName}</bdi>
      </p>
      <AddressLines zone={order.zone} address={contact} />
      <div className="mt-3 flex flex-wrap gap-2">
        <CallLink phone={contact.phone} label={t('driver.orders.callCustomer', { name: order.customerName })} className="lg:bg-card" />
        {location && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-navy-50 px-4 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <MapPin aria-hidden className="size-4" />
            {t('driver.orders.map')}
          </a>
        )}
      </div>
    </Box>
  )
}
