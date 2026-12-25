import { createFileRoute } from '@tanstack/react-router'

import { MorePage } from '../../../features/admin/shell/more-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/more')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.more')),
  component: More,
})

function More() {
  return <MorePage profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />
}
