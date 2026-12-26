import { createFileRoute } from '@tanstack/react-router'

import { useShift } from '../../../features/driver/shift/shift'
import { TopupPage } from '../../../features/wallet/topup-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/driver/wallet/add')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wallet.topup')),
  component: () => <TopupPage backTo="/driver/wallet" supportPhone={useShift().supportPhone} />,
})
