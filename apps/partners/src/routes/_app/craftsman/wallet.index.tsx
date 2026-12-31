import { createFileRoute } from '@tanstack/react-router'

import { CraftsmanWalletPage } from '../../../features/craftsman/wallet-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/wallet/')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('craftsman.nav.wallet')),
  component: CraftsmanWalletPage,
})
