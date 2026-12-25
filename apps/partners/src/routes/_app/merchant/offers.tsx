import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { OffersPage } from '../../../features/merchant/offers/offers-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/offers')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.nav.offers')),
  component: Offers,
})

function Offers() {
  const isOpen = useChildMatches().length > 0
  return <OffersPage detail={isOpen ? <Outlet /> : null} />
}
