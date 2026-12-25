import { createFileRoute } from '@tanstack/react-router'

import { OfferDetail } from '../../../features/merchant/offers/offer-form'

export const Route = createFileRoute('/_app/merchant/offers/$offerId')({ component: OneOffer })

function OneOffer() {
  const { offerId } = Route.useParams()
  return <OfferDetail key={offerId} id={offerId} />
}
