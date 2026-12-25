import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute } from '@tanstack/react-router'

import { useCustomer } from '../features/account/use-customer'
import { OrdersPage } from '../features/orders/orders-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/orders/')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('orders.title')),
  component: Orders,
})

function Orders() {
  const { customer, isUnknown } = useCustomer()
  return isUnknown ? <ConnectionProblem /> : <OrdersPage userId={customer?.id ?? null} />
}
