import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { AdminOrderDetail } from '../../../features/admin/orders/order-detail'

export const Route = createFileRoute('/_app/admin/orders/$orderId')({ component: OpenOrder })

function OpenOrder() {
  const { orderId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate()
  return <AdminOrderDetail key={orderId} id={orderId} onClose={() => void navigate({ to: '/admin/orders', search })} />
}
