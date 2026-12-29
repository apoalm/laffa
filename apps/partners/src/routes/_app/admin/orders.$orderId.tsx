import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { AdminOrderDetail } from '../../../features/admin/orders/order-detail'

export const Route = createFileRoute('/_app/admin/orders/$orderId')({ component: OpenOrder })

function OpenOrder() {
  const { orderId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate()
  const { view, ...list } = search
  return (
    <AdminOrderDetail
      key={orderId}
      id={orderId}
      view={view ?? null}
      onView={(next) => void navigate({ to: '/admin/orders/$orderId', params: { orderId }, search: { ...list, view: next }, replace: true, resetScroll: false })}
      onClose={() => void navigate({ to: '/admin/orders', search: list })}
    />
  )
}
