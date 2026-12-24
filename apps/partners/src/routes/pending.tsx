import { createFileRoute } from '@tanstack/react-router'

import { ReviewPage } from '../features/review-page'
import { guard } from '../lib/guard'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/pending')({
  beforeLoad: guard,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('pending.title')),
  component: Pending,
})

function Pending() {
  const { supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  return <ReviewPage status="pending" supportPhone={supportPhone} />
}
