import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute } from '@tanstack/react-router'

import { customerRedirect } from '../features/account/account-access'
import { AddressesPage } from '../features/address/addresses-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/account/addresses/')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('address.mine')),
  component: Addresses,
})

function Addresses() {
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  return profile ? <AddressesPage userId={profile.id} /> : <ConnectionProblem />
}
