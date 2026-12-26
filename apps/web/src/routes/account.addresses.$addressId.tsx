import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute } from '@tanstack/react-router'

import { customerRedirect } from '../features/account/account-access'
import { AddressPage } from '../features/address/address-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/account/addresses/$addressId')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match, params }) => pageTitle(match.context.bootstrap.locale, (t) => t(params.addressId === 'new' ? 'address.new' : 'address.edit')),
  component: Address,
})

function Address() {
  const { addressId } = Route.useParams()
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  if (!profile) return <ConnectionProblem />
  return <AddressPage key={addressId} customer={profile} id={addressId === 'new' ? undefined : addressId} />
}
