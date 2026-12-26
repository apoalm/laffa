import { createFileRoute, getRouteApi } from '@tanstack/react-router'

import { TopupPage } from '../../../features/wallet/topup-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/store/wallet/add')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wallet.topup')),
  component: AddMoney,
})

const app = getRouteApi('/_app/merchant')

function AddMoney() {
  const supportPhone = app.useRouteContext({ select: (context) => context.bootstrap.supportPhone })
  return <TopupPage backTo="/merchant/store/wallet" supportPhone={supportPhone} />
}
