import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { OFFER_TABS, OffersPage } from '../../../features/admin/offers/offers-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/offers')({
  validateSearch: z.object({ tab: z.enum(OFFER_TABS).default('running').catch('running') }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.offers')),
  component: Offers,
})

function Offers() {
  const isOpen = useChildMatches().length > 0
  return <OffersPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
