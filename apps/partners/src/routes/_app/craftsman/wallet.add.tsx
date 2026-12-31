import { createFileRoute } from '@tanstack/react-router'

import { useCraftShift } from '../../../features/craftsman/shift/shift'
import { TopupPage } from '../../../features/wallet/topup-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/wallet/add')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wallet.topup')),
  component: () => <TopupPage backTo="/craftsman/wallet" supportPhone={useCraftShift().supportPhone} />,
})
