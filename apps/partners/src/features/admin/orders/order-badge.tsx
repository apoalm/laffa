import { cairoDaysAgo, cairoDayStart, type ChatAlert, formatShortDay, type OrderAlert, type OrderStatus, type PrescriptionStatus, type ServiceAlert, type ServiceStatus } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { LOOKS, type Look } from './order-state'

const SERVICES: Record<ServiceStatus, Look | 'new'> = {
  pending: 'paused', accepted: 'open', quoted: 'paused', approved: 'open', completed: 'new', rejected_after_quote: 'closed', cancelled: 'closed',
}

const REQUESTS = {
  pending: { text: 'admin.orders.state.pending', look: 'paused' },
  quoted: { text: 'merchant.rx.state.quoted', look: 'paused' },
  // Its order takes its place at once.
  accepted: { text: 'admin.rx.event.accepted', look: 'open' },
  declined: { text: 'merchant.rx.state.declined', look: 'closed' },
  rejected: { text: 'admin.rx.event.rejected', look: 'soldout' },
  cancelled: { text: 'admin.orders.state.cancelled', look: 'closed' },
  expired: { text: 'merchant.rx.state.expired', look: 'closed' },
} as const satisfies Record<PrescriptionStatus, { text: string; look: Look }>

type Work = { kind: 'service'; status: ServiceStatus } | { kind: 'order'; status: OrderStatus } | { kind: 'prescription'; status: PrescriptionStatus; quotedAt: string | null }
export type WorkAlert = OrderAlert | ChatAlert | ServiceAlert

/** Says why something needs an admin. */
export function useAlertText() {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  return (alert: WorkAlert): string => {
    if ('day' in alert) {
      const start = cairoDayStart(alert.day)
      // Inside a sentence.
      const day = cairoDaysAgo(start, now) === 1 ? t('ago.days', { count: 1 }).toLowerCase() : formatShortDay(start, now, locale)
      return t(`admin.craft.${alert.kind}`, { day })
    }
    const { kind, minutes } = alert
    if (kind === 'noCraftsman') return t('admin.craft.noCraftsman', { count: minutes })
    return kind === 'late' || kind === 'stalled' ? t(`admin.rx.${kind}`, { count: minutes }) : t(`admin.orders.${kind}`, { count: minutes })
  }
}

/** Why an order, a prescription or a request for a craftsman needs help, or where it stands. */
export function OrderBadge({ work, alert }: { work: Work; alert?: WorkAlert | null }) {
  const { t } = useTranslation()
  const alertText = useAlertText()
  if (alert) return <Badge variant="soldout">{alertText(alert)}</Badge>
  if (work.kind === 'service') return <Badge variant={SERVICES[work.status]}>{t(`admin.craft.state.${work.status}`)}</Badge>
  if (work.kind === 'prescription' && work.status === 'expired' && work.quotedAt === null) return <Badge variant="closed">{t('merchant.rx.chat.abandoned')}</Badge>
  const { text, look } = work.kind === 'prescription' ? REQUESTS[work.status] : { text: `admin.orders.state.${work.status}` as const, look: LOOKS[work.status] }
  return <Badge variant={look}>{t(text)}</Badge>
}
