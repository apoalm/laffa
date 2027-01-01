import { type StoreWork, workTab } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { PushAskCard } from '@laffa/web-core/push/ask-card'
import { usePush } from '@laffa/web-core/push/use-push'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { BellRing, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { StartBand } from '../../dashboard/start-band'
import { useMyStore } from '../shell/my-store'
import { isRinging, useReception } from './reception'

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

/** The first thing on the page of the orders, until the sound is on. */
export function StartCard() {
  const { t } = useTranslation()
  const { isReceiving, newOrders } = useReception()
  if (isReceiving) return null
  return (
    <StartBand
      icon={BellRing}
      title={newOrders.length > 0 ? t('merchant.reception.waiting', { count: newOrders.length }) : t('merchant.reception.ready')}
      hint={t('merchant.reception.startHint')}
      action={<StartButton className="max-lg:w-full" />}
    />
  )
}

/** Once the work itself has started. */
export function ReceptionPushCard() {
  const { t } = useTranslation()
  const { isReceiving } = useReception()
  const { isComputer } = usePush()
  if (!isReceiving) return null
  return <PushAskCard title={t('push.ask.orders')} hint={t(isComputer ? 'push.ask.merchantWide' : 'push.ask.merchant')} />
}

/** What has to stay open for new orders to be heard. */
export function KeepOpenHint() {
  const { t } = useTranslation()
  const { isReceiving } = useReception()
  const { state, isComputer } = usePush()
  if (!isReceiving) return null
  return <p className="text-hint text-muted-foreground max-lg:text-center">{t(state === 'on' && isComputer ? 'merchant.reception.keepBrowser' : 'merchant.reception.keepOpen')}</p>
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
  const { isReceiving, isOffline, newOrders, unread } = useReception()
  const isWide = useIsWide()
  const pathname = useLocation({ select: (location) => location.pathname })
  const isListShown = pathname === '/merchant/orders' || (isWide && pathname.startsWith('/merchant/orders'))
  const order = [...newOrders.filter(isRinging), ...unread].find(({ id }) => !pathname.endsWith(`/${id}`))
  const nameOf = (work: StoreWork) => t(!isRinging(work) ? 'chat.newMessage' : work.kind === 'order' ? 'merchant.reception.newOrder' : 'merchant.rx.request')
  // A store without hours has no customers yet.
  const mayStart = !isReceiving && store.hours.length > 0
  if (isListShown || (!order && !isOffline && !mayStart)) return null
  return (
    <div className="sticky top-0 z-20 mx-auto flex w-full max-w-phone shrink-0 flex-col gap-2 bg-background px-5 pt-3 lg:static lg:mx-0 lg:max-w-none lg:px-6 lg:pt-4">
      {order && (
        <section
          aria-label={nameOf(order)}
          className="flex items-center gap-3 rounded-xl bg-primary px-4 py-2.5 text-small text-primary-foreground"
        >
          <BellRing aria-hidden className="size-5 shrink-0" />
          <p role="status" className="min-w-0 flex-1">
            <span className="block font-extrabold">
              {nameOf(order)} <bdi>#{order.number}</bdi>
            </span>
            <span className="block wrap-anywhere">
              <bdi>{order.customerName}</bdi> · {order.kind === 'order' ? formatPrice(order.totalCents, locale) : nameIn(locale, order.zone)}
            </span>
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void navigate({ to: '/merchant/orders/$orderId', params: { orderId: order.id }, search: { tab: workTab(order) } })}
            className="min-h-11 border-0 px-4 text-small"
          >
            {t('merchant.reception.open')}
          </Button>
        </section>
      )}
      {isOffline && <OfflineNotice />}
      {mayStart && <StartButton className="w-full lg:w-auto lg:self-start" />}
    </div>
  )
}
