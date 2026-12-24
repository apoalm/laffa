import { SuspendedPage } from '@laffa/web-core/components/suspended-page'
import { createFileRoute } from '@tanstack/react-router'

import { guard } from '../lib/guard'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/suspended')({
  beforeLoad: guard,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.suspended.title')),
  component: Suspended,
})

function Suspended() {
  return <SuspendedPage supportPhone={Route.useRouteContext({ select: (context) => context.bootstrap.supportPhone })} />
}
