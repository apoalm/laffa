import { createFileRoute } from '@tanstack/react-router'

import { OrderDetail } from '../../../features/merchant/orders/order-detail'

export const Route = createFileRoute('/_app/merchant/orders/$orderId')({ component: OneOrder })

function OneOrder() {
  const { orderId } = Route.useParams()
  return <OrderDetail key={orderId} id={orderId} tab={Route.useSearch().tab} />
}
