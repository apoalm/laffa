import { createFileRoute } from '@tanstack/react-router'

import { OrdersPage } from '../../../features/merchant/orders/orders-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/orders')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.nav.orders')),
  component: OrdersPage,
})
