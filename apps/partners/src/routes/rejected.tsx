import { createFileRoute } from '@tanstack/react-router'

import { ReviewPage } from '../features/review-page'
import { guard } from '../lib/guard'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/rejected')({
  beforeLoad: guard,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('rejected.title')),
  component: Rejected,
})

function Rejected() {
  const { supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  return <ReviewPage status="rejected" supportPhone={supportPhone} />
}
