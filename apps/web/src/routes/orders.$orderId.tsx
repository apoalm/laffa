import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute, useChildMatches, useLocation, useRouter } from '@tanstack/react-router'

import { customerRedirect } from '../features/account/account-access'
import { OrderPage } from '../features/orders/order-page'
import { pageTitle } from '../lib/head'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The form for a problem was opened from the page of its order. */
    isReportOpenedHere?: boolean
  }
}

/** The form for a problem is a part of this page, so that neither of them loses what was written in it. */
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
  const navigate = Route.useNavigate()
  const router = useRouter()
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  const isReporting = useChildMatches({ select: (matches) => matches.length > 0 })
  const isOpenedHere = useLocation({ select: ({ state }) => state.isReportOpenedHere === true })
  if (!profile) return <ConnectionProblem />

  function closeReport() {
    // The way back is the page before. A form from a link has none, and stays out of the history.
    if (isOpenedHere) return router.history.back()
    void navigate({ to: '/orders/$orderId', params: { orderId }, replace: true })
  }
  // The key keeps a question about one order from staying open over the next one.
  return <OrderPage key={orderId} id={orderId} userId={profile.id} isReporting={isReporting} onCloseReport={closeReport} />
}
