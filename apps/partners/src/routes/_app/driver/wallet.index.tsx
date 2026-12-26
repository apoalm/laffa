import { createFileRoute } from '@tanstack/react-router'

import { DriverWalletPage } from '../../../features/driver/wallet-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/driver/wallet/')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wallet.title')),
  component: DriverWalletPage,
})
