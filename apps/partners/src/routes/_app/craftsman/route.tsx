import { createFileRoute, Outlet } from '@tanstack/react-router'

import { CraftsmanShell, CraftsmanSkeleton } from '../../../features/craftsman/shell/craftsman-shell'
import { pageTitle } from '../../../lib/head'

/** Around every page of the dashboard. */
export const Route = createFileRoute('/_app/craftsman')({
  // The browser reads the data itself. The server only decides who may see the page.
  ssr: 'data-only',
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.craftsman')),
  pendingComponent: () => <CraftsmanSkeleton profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />,
  component: Craftsman,
})

function Craftsman() {
  const { profile, supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  // The guard lets nobody in without one. It is missing for a moment while somebody signs out.
  if (!profile) return <CraftsmanSkeleton profile={null} />
  return (
    <CraftsmanShell profile={profile} supportPhone={supportPhone}>
      <Outlet />
    </CraftsmanShell>
  )
}
