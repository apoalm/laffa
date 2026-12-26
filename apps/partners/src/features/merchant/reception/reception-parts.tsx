import { formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { BellRing, Volume2, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useMyStore } from '../shell/my-store'
import { useReception } from './reception'

export function StartButton({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { start } = useReception()
  const [isStarting, setIsStarting] = useState(false)
  return (
    <Button
      type="button"
      loading={isStarting}
      onClick={() => {
        setIsStarting(true)
        void start().finally(() => setIsStarting(false))
      }}
      className={className}
    >
      <Volume2 aria-hidden />
      {t('merchant.reception.start')}
    </Button>
  )
}

/** Says that new orders will be heard. */
export function LivePill({ className }: { className?: string }) {
  const { t } = useTranslation()
  const { isReceiving, isOffline } = useReception()
  // Without a connection it could not keep the promise.
  if (!isReceiving || isOffline) return null
  return (
    <p className={cn('flex min-h-11 items-center gap-2 rounded-xl bg-teal-50 px-3 text-small font-semibold text-success', className)}>
      <span aria-hidden className="mx-1 size-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-100" />
      {t('merchant.reception.live')}
    </p>
  )
}

export function OfflineNotice() {
  const { t } = useTranslation()
  if (!useReception().isOffline) return null
  return (
    <div role="alert" className="flex items-center gap-3 rounded-xl bg-yellow-100 px-4 py-3 text-small text-yellow-900">
      <WifiOff aria-hidden className="size-5 shrink-0" />
      <p>
        <span className="font-extrabold">{t('merchant.reception.offlineTitle')}</span> {t('merchant.reception.offline')}
      </p>
    </div>
  )
}

/** The first thing on the page of the orders, until the sound is on. */
export function StartCard() {
  const { t } = useTranslation()
  const { isReceiving, newOrders } = useReception()
  if (isReceiving) return null
  return (
    <Card className="flex shrink-0 flex-col items-center gap-3 text-center lg:max-w-6xl lg:flex-row lg:bg-navy-800 lg:text-start lg:text-white">
      <span className="flex size-14 shrink-0 -rotate-4 items-center justify-center rounded-t-tile rounded-b-xl bg-orange-50 text-orange-600 lg:size-11 lg:rounded-t-2xl lg:rounded-b-lg">
        <BellRing aria-hidden className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-title font-extrabold">
          {newOrders.length > 0 ? t('merchant.reception.waiting', { count: newOrders.length }) : t('merchant.reception.ready')}
        </p>
        <p className="text-small text-muted-foreground lg:text-white">{t('merchant.reception.startHint')}</p>
      </div>
      <StartButton className="max-lg:w-full" />
    </Card>
  )
}

/**
 * An order that waits, a connection that is gone, or a sound that is off. It stands above every page but the list
 * of the orders, which shows all of it itself. On a phone an open order takes the place of that list.
 */
export function ReceptionBar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const store = useMyStore()
  const { isReceiving, isOffline, newOrders } = useReception()
  const isWide = useIsWide()
  const pathname = useLocation({ select: (location) => location.pathname })
  const isListShown = pathname === '/merchant/orders' || (isWide && pathname.startsWith('/merchant/orders'))
  const order = newOrders.find(({ id }) => !pathname.endsWith(`/${id}`))
  // A store without hours has no customers yet.
  const mayStart = !isReceiving && store.hours.length > 0
  if (isListShown || (!order && !isOffline && !mayStart)) return null
  return (
    <div className="sticky top-0 z-20 mx-auto flex w-full max-w-phone shrink-0 flex-col gap-2 bg-background px-5 pt-3 lg:static lg:mx-0 lg:max-w-none lg:px-6 lg:pt-4">
      {order && (
        <section
          aria-label={t('merchant.reception.newOrder')}
          className="flex items-center gap-3 rounded-xl bg-primary px-4 py-2.5 text-small text-primary-foreground"
        >
          <BellRing aria-hidden className="size-5 shrink-0" />
          <p role="status" className="min-w-0 flex-1">
            <span className="block font-extrabold">
              {t('merchant.reception.newOrder')} <bdi>#{order.number}</bdi>
            </span>
            <span className="block wrap-anywhere">
              <bdi>{order.customerName}</bdi> · {formatPrice(order.totalCents, locale)}
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void navigate({ to: '/merchant/orders/$orderId', params: { orderId: order.id }, search: { tab: 'new' } })}
            className="min-h-11 border-0 px-4 text-small"
          >
            {t('merchant.reception.open')}
          </Button>
        </section>
      )}
      <OfflineNotice />
      {mayStart && <StartButton className="w-full lg:w-auto lg:self-start" />}
    </div>
  )
}
