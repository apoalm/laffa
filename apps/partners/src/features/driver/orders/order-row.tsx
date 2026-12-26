import type { DriverOrderSummary } from '@laffa/api'

import type { DriverTab } from './order-state'

export function OrderRow({ order }: { order: DriverOrderSummary; tab: DriverTab }) {
  return <li>#{order.number}</li>
}
