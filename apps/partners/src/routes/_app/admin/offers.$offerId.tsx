import { createFileRoute } from '@tanstack/react-router'

import { AdminOfferDetail } from '../../../features/admin/offers/offers-page'

export const Route = createFileRoute('/_app/admin/offers/$offerId')({ component: OneOffer })

function OneOffer() {
  const { offerId } = Route.useParams()
  return <AdminOfferDetail key={offerId} id={offerId} tab={Route.useSearch().tab} />
}
