import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute } from '@tanstack/react-router'

import { customerRedirect } from '../features/account/account-access'
import { OrderPage } from '../features/orders/order-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/orders/$orderId')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('order.title')),
  component: Order,
})

function Order() {
  const { orderId } = Route.useParams()
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  // The key keeps a question about one order from staying open over the next one.
  return profile ? <OrderPage key={orderId} id={orderId} userId={profile.id} /> : <ConnectionProblem />
}
