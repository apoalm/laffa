import type { OrderAlert, OrderStatus } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useTranslation } from 'react-i18next'

import { LOOKS } from './order-state'

/** Why an order needs help, or where it stands. */
export function OrderBadge({ status, alert }: { status: OrderStatus; alert?: OrderAlert | null }) {
  const { t } = useTranslation()
  if (alert) return <Badge variant="soldout">{t(`admin.orders.${alert.kind}`, { count: alert.minutes })}</Badge>
  return <Badge variant={LOOKS[status]}>{t(`admin.orders.state.${status}`)}</Badge>
}
