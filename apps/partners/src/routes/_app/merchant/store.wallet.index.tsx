import { createFileRoute } from '@tanstack/react-router'

import { StorePage } from '../../../features/merchant/store/store-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/store/wallet/')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.store.wallet')),
  component: () => <StorePage part="wallet" />,
})
