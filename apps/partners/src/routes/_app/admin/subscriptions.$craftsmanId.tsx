import { createFileRoute } from '@tanstack/react-router'

import { SubscriptionDetail } from '../../../features/admin/subscriptions/subscription-detail'

export const Route = createFileRoute('/_app/admin/subscriptions/$craftsmanId')({ component: OneSubscription })

function OneSubscription() {
  const { craftsmanId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  return <SubscriptionDetail key={craftsmanId} id={craftsmanId} onClose={() => void navigate({ to: '/admin/subscriptions', search: { tab } })} />
}
