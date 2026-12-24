import { createFileRoute } from '@tanstack/react-router'

import { AreaPage } from '../../features/area-page'
import { pageTitle } from '../../lib/head'

export const Route = createFileRoute('/_app/admin')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.admin')),
  component: Admin,
})

function Admin() {
  return <AreaPage area="admin" profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />
}
