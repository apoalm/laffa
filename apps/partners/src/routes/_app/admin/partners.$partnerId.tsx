import { createFileRoute } from '@tanstack/react-router'

import { PartnerReview } from '../../../features/admin/partners/partner-review'

export const Route = createFileRoute('/_app/admin/partners/$partnerId')({ component: OnePartner })

function OnePartner() {
  const { partnerId } = Route.useParams()
  return <PartnerReview key={partnerId} id={partnerId} tab={Route.useSearch().tab} />
}
