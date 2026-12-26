import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Switch } from '@laffa/ui/components/switch'
import { cn } from '@laffa/ui/lib/utils'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { BellRing, Bike, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OfflineNotice } from '../../dashboard/offline-notice'
import { StartBand } from '../../dashboard/start-band'
import { routeText } from '../../orders/route-text'
import { useShift } from './shift'

function PressButton({ label, onPress, className }: { label: string; onPress(): Promise<void>; className?: string }) {
  const [isWorking, setIsWorking] = useState(false)
  return (
    <Button
      type="button"
      loading={isWorking}
      onClick={() => {
        setIsWorking(true)
        void onPress().finally(() => setIsWorking(false))
      }}
      className={className}
    >
      <Volume2 aria-hidden />
      {label}
    </Button>
  )
}

const Dot = () => <span aria-hidden className="mx-1 size-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-100" />

/** Whether the driver receives orders, and the one thing to press if they do not. */
export function ShiftCard() {
  const { t } = useTranslation()
  const { driving, isHearing, isOffline, isChanging, start, stop, hear } = useShift()
  if (driving.state === 'off') {
    return (
      <StartBand
        icon={Bike}
        title={t('driver.shift.off')}
        hint={t('driver.shift.offHint')}
        action={<PressButton label={t('driver.shift.start')} onPress={start} className="max-lg:w-full" />}
      />
    )
  }
  const hint = isOffline
    ? 'driver.shift.offlineHint'
    : driving.state === 'low_balance'
      ? 'driver.offers.lowBalance'
      : isHearing
        ? 'driver.shift.onHint'
        : 'driver.shift.silent'
  return (
    <div className="flex shrink-0 flex-col gap-3 lg:max-w-xl">
      {isOffline && <OfflineNotice />}
      <Card className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-extrabold">
            <Dot />
            {t('driver.shift.on')}
          </p>
          <p className="text-hint text-muted-foreground">{t(hint)}</p>
        </div>
        <Switch checked onCheckedChange={stop} pending={isChanging} label={t('driver.shift.switch')} />
      </Card>
      {!isHearing && <PressButton label={t('driver.shift.sound')} onPress={hear} className="w-full" />}
    </div>
  )
}

/** Says at the side of a wide screen that new orders will be heard. */
export function ShiftPill() {
  const { t } = useTranslation()
  const { driving, isHearing, isOffline } = useShift()
  // Without a connection, or without the fee, it could not keep the promise.
  if (!isHearing || isOffline || driving.state === 'low_balance') return null
  return (
    <p className="flex min-h-11 items-center gap-2 rounded-xl bg-teal-50 px-3 text-small font-semibold text-success">
      <Dot />
      {t('driver.shift.live')}
    </p>
  )
}

/**
 * An order that an admin gave the driver stands above every page until they open it. A lost connection or a sound
 * that is off stand there too where the card of the shift is not in sight.
 */
export function ShiftBar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const pathname = useLocation({ select: (location) => location.pathname })
  const { driving, given, isHearing, isOffline, hear } = useShift()
  const isCardShown = pathname === '/driver/orders' || (isWide && pathname.startsWith('/driver/orders'))
  const order = given.find(({ id }) => !pathname.endsWith(`/${id}`))
  const isSilent = !isCardShown && driving.state !== 'off' && !isHearing
  const isLost = !isCardShown && isOffline
  if (!order && !isSilent && !isLost) return null
  return (
    <div className="sticky top-0 z-20 mx-auto flex w-full max-w-phone shrink-0 flex-col gap-2 bg-background px-5 pt-3 lg:static lg:mx-0 lg:max-w-none lg:px-6 lg:pt-4">
      {order && (
        <section
          aria-label={t('driver.orders.assigned', { number: `#${order.number}` })}
          className="flex items-center gap-3 rounded-xl bg-primary px-4 py-2.5 text-small text-primary-foreground"
        >
          <BellRing aria-hidden className="size-5 shrink-0" />
          <p role="status" className="min-w-0 flex-1">
            <span className="block font-extrabold">{t('driver.orders.assigned', { number: `#${order.number}` })}</span>
            <span className="block wrap-anywhere">{routeText(t, locale, order)}</span>
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void navigate({ to: '/driver/orders/$orderId', params: { orderId: order.id }, search: { tab: 'mine' } })}
            className="min-h-11 border-0 px-4 text-small"
          >
            {t('driver.orders.open')}
          </Button>
        </section>
      )}
      {isLost && <OfflineNotice />}
      {isSilent && <PressButton label={t('driver.shift.sound')} onPress={hear} className={cn('w-full', isWide && 'w-auto self-start')} />}
    </div>
  )
}
