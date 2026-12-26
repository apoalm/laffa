import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute } from '@tanstack/react-router'

import { customerRedirect } from '../features/account/account-access'
import { WalletPage } from '../features/wallet/wallet-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/account/wallet')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.wallet')),
  component: MyWallet,
})

function MyWallet() {
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  return profile ? <WalletPage userId={profile.id} /> : <ConnectionProblem />
}
