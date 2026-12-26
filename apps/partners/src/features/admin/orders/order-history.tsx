import type { AdminOrder, AdminOrderEvent } from '@laffa/api'
import { cairoDaysAgo, formatClock, formatDateTime } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Box } from '../../orders/box'

function eventText(t: TFunction, { kind, driverName }: AdminOrderEvent, prepMinutes: number | null): string {
  if (kind === 'accepted') return t('admin.orders.event.accepted', { count: prepMinutes ?? 0 })
  return t(`admin.orders.event.${kind}`, { driver: driverName ? `\u2068${driverName}\u2069` : t('admin.orders.driver') })
}

/** Everything that happened to an order, and who did it. */
export function OrderHistory({ order }: { order: AdminOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const reasonOf = ({ kind, reason }: AdminOrderEvent) => (kind === 'failed' && order.failure ? t(`merchant.orders.failure.${order.failure}`) : reason)
  return (
    <Box>
      <h3 className="pb-2 text-option font-extrabold">{t('admin.orders.history')}</h3>
      <ol className="flex flex-col gap-2 text-small">
        {order.events.map((event) => {
          const reason = reasonOf(event)
          return (
            <li key={event.id} data-event className="flex gap-3">
              <time dateTime={event.at} className="w-18 shrink-0 text-muted-foreground">
                {cairoDaysAgo(event.at, now) === 0 ? formatClock(event.at, locale) : formatDateTime(event.at, locale)}
              </time>
              <div className="min-w-0 wrap-anywhere">
                <p>{eventText(t, event, order.prepMinutes)}</p>
                {reason && <p className="text-hint text-muted-foreground">{t('admin.orders.reason', { reason: `\u2068${reason}\u2069` })}</p>}
                {event.isByLaffa && <p className="text-hint text-muted-foreground">{t('admin.orders.byLaffa')}</p>}
              </div>
            </li>
          )
        })}
      </ol>
    </Box>
  )
}
