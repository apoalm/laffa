import { SuspendedPage } from '@laffa/web-core/components/suspended-page'
import { createFileRoute } from '@tanstack/react-router'

import { suspendedRedirect } from '../features/account/account-access'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/suspended')({
  beforeLoad: ({ context }) => {
    const target = suspendedRedirect(context.bootstrap.profile)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.suspended.title')),
  component: Suspended,
})

function Suspended() {
  return <SuspendedPage supportPhone={Route.useRouteContext({ select: (context) => context.bootstrap.supportPhone })} />
}
