import { createFileRoute } from '@tanstack/react-router'

import { AreaPage } from '../../features/area-page'
import { pageTitle } from '../../lib/head'

export const Route = createFileRoute('/_app/merchant')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.merchant')),
  component: Merchant,
})

function Merchant() {
  return <AreaPage area="merchant" profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />
}
