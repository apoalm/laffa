import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { DriverOrderDetail } from '../../../features/driver/orders/order-detail'

export const Route = createFileRoute('/_app/driver/orders/$orderId')({ component: OpenOrder })

function OpenOrder() {
  const { orderId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate()
  return <DriverOrderDetail key={orderId} id={orderId} onClose={() => void navigate({ to: '/driver/orders', search: { tab } })} />
}
