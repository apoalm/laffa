import { createFileRoute } from '@tanstack/react-router'

import { AreaPage } from '../../features/area-page'
import { pageTitle } from '../../lib/head'

export const Route = createFileRoute('/_app/craftsman')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.craftsman')),
  component: Craftsman,
})

function Craftsman() {
  return <AreaPage area="craftsman" profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />
}
