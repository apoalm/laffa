import type { AdminOrder, AdminOrderEvent, PrescriptionEvent } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDateTime, formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Box } from '../../orders/box'

type Line = { key: string; at: string; text: string; hint?: string | null; reason: string | null; isByLaffa?: boolean }

/** What happened, each with its time. */
export function History({ lines }: { lines: readonly Line[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  return (
    <Box>
      <h3 className="pb-2 text-option font-extrabold">{t('admin.orders.history')}</h3>
      <ol className="flex flex-col gap-2 text-small">
        {lines.map(({ key, at, text, hint, reason, isByLaffa }) => (
          <li key={key} data-event className="flex gap-3">
            <time dateTime={at} className="w-18 shrink-0 text-muted-foreground">
              {cairoDaysAgo(at, now) === 0 ? formatClock(at, locale) : formatDateTime(at, locale)}
            </time>
            <div className="min-w-0 wrap-anywhere">
              <p>{text}</p>
              {hint && <p className="text-hint text-muted-foreground">{hint}</p>}
              {reason && <p className="text-hint text-muted-foreground">{t('admin.orders.reason', { reason: `\u2068${reason}\u2069` })}</p>}
              {isByLaffa && <p className="text-hint text-muted-foreground">{t('admin.orders.byLaffa')}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Box>
  )
}

function usePrescriptionLines(events: readonly PrescriptionEvent[]): Line[] {
  const { t } = useTranslation()
  const locale = useLocale()
  return events.map(({ kind, at, cents, prepMinutes, reason }) => ({
    key: kind, at, reason, hint: prepMinutes === null ? null : t('admin.rx.prep', { count: prepMinutes }), text: t(`admin.rx.event.${kind}`, { price: formatPrice(cents ?? 0, locale) }),
  }))
}

/** What happened to a prescription that is no order. */
export const PrescriptionHistory = ({ events }: { events: readonly PrescriptionEvent[] }) => <History lines={usePrescriptionLines(events)} />

function eventText(t: TFunction, { kind, driverName }: AdminOrderEvent, prepMinutes: number | null): string {
  if (kind === 'accepted') return t('admin.orders.event.accepted', { count: prepMinutes ?? 0 })
  return t(`admin.orders.event.${kind}`, { driver: driverName ? `\u2068${driverName}\u2069` : t('admin.orders.driver') })
}

/** Everything that happened to an order, and who did it. */
export function OrderHistory({ order }: { order: AdminOrder }) {
  const { t } = useTranslation()
  const before = usePrescriptionLines(order.prescriptionEvents)
  const lines = order.events.map((event): Line => ({
    key: String(event.id),
    at: event.at,
    text: eventText(t, event, order.prepMinutes),
    reason: event.kind === 'failed' && order.failure ? t(`merchant.orders.failure.${order.failure}`) : event.reason,
    isByLaffa: event.isByLaffa,
  }))
  return <History lines={[...before, ...lines]} />
}
