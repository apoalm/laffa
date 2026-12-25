import { createFileRoute } from '@tanstack/react-router'

import { ApplicationPage, ApplicationSkeleton } from '../features/application/application-page'
import { guard } from '../lib/guard'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/rejected')({
  // The browser reads the data of a partner itself. The server only decides who may see the page.
  ssr: 'data-only',
  beforeLoad: guard,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('application.title')),
  pendingComponent: () => <ApplicationSkeleton />,
  component: Rejected,
})

function Rejected() {
  const { profile, supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  // Nobody without a profile gets past the guard.
  return profile && <ApplicationPage key={profile.id} profile={profile} supportPhone={supportPhone} />
}
