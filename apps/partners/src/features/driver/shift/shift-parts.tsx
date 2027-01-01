import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { PushAskCard } from '@laffa/web-core/push/ask-card'
import { usePush } from '@laffa/web-core/push/use-push'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { Bike } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ShiftBar, ShiftCard, ShiftPill } from '../../dashboard/shift-card'
import { routeText } from '../../orders/route-text'
import { useShift } from './shift'

/** Whether the driver receives orders. */
export function DriverShiftCard() {
  const { t } = useTranslation()
  const { driving, isHearing, isOffline, isChanging, start, stop, hear } = useShift()
  const isPushed = usePush().state === 'on'
  const hint = isOffline
    ? 'driver.shift.offlineHint'
    : driving.state === 'low_balance'
      ? 'driver.offers.lowBalance'
      : isHearing
        ? isPushed ? 'driver.shift.onPush' : 'driver.shift.onHint'
        : isPushed ? 'driver.shift.silentPush' : 'driver.shift.silent'
  return (
    <ShiftCard
      icon={Bike}
      isOn={driving.state !== 'off'}
      isHearing={isHearing}
      isChanging={isChanging}
      offline={isOffline ? t('merchant.reception.offline') : undefined}
      texts={{ offHint: t('driver.shift.offHint'), start: t('driver.shift.start'), hint: t(hint), switch: t('driver.shift.switch') }}
      start={start}
      stop={stop}
      hear={hear}
    />
  )
}

/** Once the work itself has started. */
export function DriverPushCard() {
  const { t } = useTranslation()
  const { driving } = useShift()
  if (driving.state === 'off') return null
  return <PushAskCard title={t('push.ask.orders')} hint={t('push.ask.driver')} />
}

export function DriverShiftPill() {
  const { t } = useTranslation()
  const { driving, isHearing, isOffline } = useShift()
  // Without a connection, or without the fee, it could not keep the promise.
  if (!isHearing || isOffline || driving.state === 'low_balance') return null
  return <ShiftPill>{t('driver.shift.live')}</ShiftPill>
}

export function DriverShiftBar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const pathname = useLocation({ select: (location) => location.pathname })
  const { driving, given, isHearing, isOffline, hear } = useShift()
  const isCardShown = pathname === '/driver/orders' || (isWide && pathname.startsWith('/driver/orders'))
  const order = given.find(({ id }) => !pathname.endsWith(`/${id}`))
  return (
    <ShiftBar
      given={
        order && {
          title: t('driver.orders.assigned', { number: `#${order.number}` }),
          hint: routeText(t, locale, order),
          onOpen: () => void navigate({ to: '/driver/orders/$orderId', params: { orderId: order.id }, search: { tab: 'mine' } }),
        }
      }
      offline={!isCardShown && isOffline ? t('merchant.reception.offline') : undefined}
      onHear={!isCardShown && driving.state !== 'off' && !isHearing ? hear : undefined}
    />
  )
}
