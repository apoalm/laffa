import type { MyOrder } from '@laffa/api'
import { formatClock } from '@laffa/shared'
import { cn } from '@laffa/ui/lib/utils'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { TFunction } from 'i18next'
import { Ban, Bike, ChefHat, CircleAlert, CircleCheck, type LucideIcon, Send, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../shell/use-now'

const TONES = {
  orange: { box: 'bg-orange-50', tile: 'bg-orange-500' },
  teal: { box: 'bg-teal-50', tile: 'bg-teal-500' },
  red: { box: 'bg-red-50', tile: 'bg-red-600' },
  sand: { box: 'bg-sand-200', tile: 'bg-sand-600' },
}
const LOOKS = {
  pending: { tone: 'orange', icon: Send },
  accepted: { tone: 'orange', icon: ChefHat },
  driver_assigned: { tone: 'orange', icon: Bike },
  picked_up: { tone: 'orange', icon: Bike },
  delivered: { tone: 'teal', icon: CircleCheck },
  rejected: { tone: 'red', icon: X },
  cancelled: { tone: 'sand', icon: Ban },
  failed: { tone: 'red', icon: CircleAlert },
} as const
const FAILURES = { refused: 'failedRefused', absent: 'failedAbsent', no_answer: 'failedNoAnswer' } as const

/** Null once the time is over: nobody is told that something comes in no time, or in less. */
function minutesLeft(from: string | null | undefined, minutes: number | null, now: number): number | null {
  if (!from || minutes === null) return null
  const left = Math.ceil((Date.parse(from) + minutes * 60_000 - now) / 60_000)
  // The clock of the page is up to a minute old, and the one of a phone may be wrong.
  return left > 0 ? Math.min(left, minutes) : null
}

const timeOf = (order: MyOrder, status: MyOrder['status']) => order.history.findLast((one) => one.status === status)?.at

/** What is happening, and in how many minutes something else does. */
function headOf(t: TFunction, order: MyOrder, now: number, clock: (iso: string) => string): { body: string | null; minutes: number | null } {
  switch (order.status) {
    case 'accepted': {
      const minutes = minutesLeft(order.acceptedAt, order.prepMinutes, now)
      return { minutes, body: minutes === null ? t('order.head.acceptedLate') : t('order.head.acceptedBody', { count: minutes }) }
    }
    case 'picked_up': {
      const minutes = minutesLeft(timeOf(order, 'picked_up'), order.deliveryMinutes, now)
      return { minutes, body: minutes === null ? null : t('order.head.picked_upBody', { count: minutes }) }
    }
    case 'cancelled': {
      if (!order.isCancelledByMe) return { minutes: null, body: t('order.head.cancelledByLaffa') }
      return { minutes: null, body: t('order.head.cancelledByMe', { time: clock(timeOf(order, 'cancelled') ?? order.createdAt) }) }
    }
    case 'failed':
      return { minutes: null, body: order.failure && t(`order.head.${FAILURES[order.failure]}`) }
    case 'rejected':
      return { minutes: null, body: null }
    case 'delivered':
      return { minutes: null, body: t(order.prescription ? 'rx.follow.deliveredBody' : 'order.head.deliveredBody') }
    default:
      return { minutes: null, body: t(`order.head.${order.status}Body`) }
  }
}

type StatusHeadProps = { tone: keyof typeof TONES; icon: LucideIcon; title: string; body: string | null; /** Until something else happens. */ minutes?: number | null; /** Over a chat, which needs the room. */ isCompact?: boolean }

/** Where something stands, in one look. */
export function StatusHead({ tone, icon: Icon, title, body, minutes = null, isCompact }: StatusHeadProps) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex items-center gap-3', isCompact ? 'rounded-xl px-3.5 py-2.5' : 'rounded-2xl p-4', TONES[tone].box)}>
      <span className={cn('flex shrink-0 items-center justify-center text-white', isCompact ? 'size-9 rounded-full' : 'size-14 -rotate-4 rounded-t-tile rounded-b-xl', TONES[tone].tile)}>
        <Icon aria-hidden className={isCompact ? 'size-5' : 'size-6'} />
      </span>
      <div className="min-w-0 flex-1">
        {/* The minutes below change all the time, and would be read out each time. */}
        <div aria-live="polite">
          <h2 className={cn('wrap-anywhere', isCompact ? 'text-body font-extrabold' : 'text-h3')}>{title}</h2>
        </div>
        {body && <p className={cn('text-muted-foreground', isCompact ? 'text-hint wrap-anywhere' : 'text-option')}>{body}</p>}
      </div>
      {minutes !== null && (
        <p className="shrink-0 rounded-xl bg-card px-3 py-2 text-center text-title font-extrabold">
          <span className="block text-caption text-muted-foreground">{t('order.eta')}</span>
          {t('order.minutes', { count: minutes })}
        </p>
      )}
    </div>
  )
}

export function OrderHead({ order, isCompact }: { order: MyOrder; isCompact?: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { body, minutes } = headOf(t, order, useNow(), (iso) => formatClock(iso, locale))
  const title = t(order.prescription && order.status === 'accepted' ? 'rx.follow.preparing' : `order.head.${order.status}`)
  // Beside the chat, it says where the rest is.
  const isDone = isCompact && order.status === 'delivered'
  return <StatusHead {...LOOKS[order.status]} title={title} body={isDone ? t('rx.chat.deliveredBody') : body} minutes={isCompact ? null : minutes} isCompact={isCompact} />
}
