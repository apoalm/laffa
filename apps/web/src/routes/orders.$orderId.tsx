import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { createFileRoute, useChildMatches, useLocation, useRouter } from '@tanstack/react-router'
import { z } from 'zod'

import { customerRedirect } from '../features/account/account-access'
import { OrderPage } from '../features/orders/order-page'
import { CHAT_VIEWS } from '../features/prescription/chat-page'
import { pageTitle } from '../lib/head'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** A part of the page of an order, such as the form for a problem, was opened from there. */
    isPartOpenedHere?: boolean
  }
}

/** The form for a problem and the reviews of a craftsman are parts of this page, so that none of them loses what was written. */
export const Route = createFileRoute('/orders/$orderId')({
  ssr: 'data-only',
  validateSearch: z.object({ view: z.enum(CHAT_VIEWS).optional().catch(undefined) }),
  beforeLoad: ({ context, location }) => {
    const target = customerRedirect(context.bootstrap, location.href)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('order.title')),
  component: Order,
})

function Order() {
  const { orderId } = Route.useParams()
  const { view } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  const part = useChildMatches({ select: ([match]) => (match ? (match.routeId === '/orders/$orderId/problem' ? 'problem' : 'reviews') : null) })
  const isOpenedHere = useLocation({ select: ({ state }) => state.isPartOpenedHere === true })
  if (!profile) return <ConnectionProblem />

  function closePart() {
    // The way back is the page before. A part from a link has none, and stays out of the history.
    if (isOpenedHere) return router.history.back()
    void navigate({ to: '/orders/$orderId', params: { orderId }, replace: true })
  }
  // The key keeps a question about one order from staying open over the next one.
  return (
    <OrderPage
      key={orderId}
      id={orderId}
      userId={profile.id}
      view={view ?? null}
      onView={(next) => void navigate({ to: '.', search: { view: next }, replace: true, resetScroll: false })}
      part={part}
      onClosePart={closePart}
    />
  )
}
