import { createFileRoute } from '@tanstack/react-router'

import { PartnerPanel } from '../../../features/admin/partners/partner-panel'

export const Route = createFileRoute('/_app/admin/partners/$partnerId')({ component: OnePartner })

function OnePartner() {
  const { partnerId } = Route.useParams()
  return <PartnerPanel key={partnerId} id={partnerId} tab={Route.useSearch().tab} />
}
