import { createFileRoute } from '@tanstack/react-router'

import { OrderDetail } from '../../../features/merchant/orders/order-detail'

export const Route = createFileRoute('/_app/merchant/orders/$orderId')({ component: OneOrder })

function OneOrder() {
  const { orderId } = Route.useParams()
  const { tab, view } = Route.useSearch()
  return <OrderDetail key={orderId} id={orderId} tab={tab} view={view ?? null} />
}
