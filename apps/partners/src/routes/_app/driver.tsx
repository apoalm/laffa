import { createFileRoute } from '@tanstack/react-router'

import { AreaPage } from '../../features/area-page'
import { pageTitle } from '../../lib/head'

export const Route = createFileRoute('/_app/driver')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.driver')),
  component: Driver,
})

function Driver() {
  return <AreaPage area="driver" profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />
}
