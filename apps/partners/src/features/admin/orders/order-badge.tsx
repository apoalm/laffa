import type { OrderAlert, OrderStatus, PrescriptionStatus } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useTranslation } from 'react-i18next'

import { LOOKS, type Look } from './order-state'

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

type Work = { kind: 'order'; status: OrderStatus } | { kind: 'prescription'; status: PrescriptionStatus }

/** Why an order or a prescription needs help, or where it stands. */
export function OrderBadge({ work, alert }: { work: Work; alert?: OrderAlert | null }) {
  const { t } = useTranslation()
  if (alert) {
    const { kind, minutes } = alert
    return <Badge variant="soldout">{work.kind === 'prescription' ? t('admin.rx.noAnswer', { count: minutes }) : t(`admin.orders.${kind}`, { count: minutes })}</Badge>
  }
  const { text, look } = work.kind === 'prescription' ? REQUESTS[work.status] : { text: `admin.orders.state.${work.status}` as const, look: LOOKS[work.status] }
  return <Badge variant={look}>{t(text)}</Badge>
}
