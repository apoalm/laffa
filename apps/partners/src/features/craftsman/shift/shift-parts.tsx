import { joinList, nameIn } from '@laffa/shared'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { PushAskCard } from '@laffa/web-core/push/ask-card'
import { usePush } from '@laffa/web-core/push/use-push'
import { useLocation, useNavigate } from '@tanstack/react-router'
import { Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { ShiftBar, ShiftCard, ShiftPill } from '../../dashboard/shift-card'
import { useCraftShift } from './shift'

/** Whether the craftsman receives requests. Nothing while the subscription has stopped: a switch would not help. */
export function CraftShiftCard() {
  const { t } = useTranslation()
  const { crafting, isHearing, isOffline, isChanging, start, stop, hear } = useCraftShift()
  const isPushed = usePush().state === 'on'
  if (crafting.state === 'expired') return null
  const hint = isOffline
    ? 'craftsman.shift.offlineHint'
    : isHearing
      ? isPushed ? 'craftsman.shift.onPush' : 'craftsman.shift.onHint'
      : isPushed ? 'driver.shift.silentPush' : 'craftsman.shift.silent'
  return (
    <ShiftCard
      icon={Wrench}
      isOn={crafting.state === 'ready'}
      isHearing={isHearing}
      isChanging={isChanging}
      offline={isOffline ? t('craftsman.shift.offline') : undefined}
      texts={{ offHint: t('craftsman.shift.offHint'), start: t('craftsman.shift.start'), hint: t(hint), switch: t('craftsman.shift.switch') }}
      start={start}
      stop={stop}
      hear={hear}
    />
  )
}

/** Once the work itself has started. */
export function CraftPushCard() {
  const { t } = useTranslation()
  const { crafting } = useCraftShift()
  if (crafting.state !== 'ready') return null
  return <PushAskCard title={t('push.ask.requests')} hint={t('push.ask.craftsman')} />
}

export function CraftShiftPill() {
  const { t } = useTranslation()
  const { crafting, isHearing, isOffline } = useCraftShift()
  // Without a connection, or without a subscription, it could not keep the promise.
  if (!isHearing || isOffline || crafting.state !== 'ready') return null
  return <ShiftPill>{t('craftsman.shift.live')}</ShiftPill>
}

export function CraftShiftBar() {
  const { t } = useTranslation()
  const locale = useLocale()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const now = useNow()
  const { short } = useWhen()
  const pathname = useLocation({ select: (location) => location.pathname })
  const { crafting, given, isListening, isHearing, isOffline, hear } = useCraftShift()
  const isCardShown = pathname === '/craftsman/requests' || (isWide && pathname.startsWith('/craftsman/requests'))
  const job = given.find(({ id }) => !pathname.endsWith(`/${id}`))
  return (
    <ShiftBar
      given={
        job && {
          title: t('craftsman.assigned', { number: `#${job.number}` }),
          hint: joinList(locale, [nameIn(locale, job.trade), nameIn(locale, job.zone), short(job, now)]),
          onOpen: () => void navigate({ to: '/craftsman/requests/$requestId', params: { requestId: job.id }, search: { tab: 'mine' } }),
        }
      }
      // The card says both, but only to somebody who is available.
      offline={isOffline && !(isCardShown && crafting.state === 'ready') ? t('craftsman.shift.offline') : undefined}
      onHear={isListening && !isHearing && !(isCardShown && crafting.state === 'ready') ? hear : undefined}
    />
  )
}
