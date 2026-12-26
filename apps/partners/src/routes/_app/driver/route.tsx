import { createFileRoute, Outlet } from '@tanstack/react-router'

import { DriverShell, DriverSkeleton } from '../../../features/driver/shell/driver-shell'
import { pageTitle } from '../../../lib/head'

/** Around every page of the dashboard. */
export const Route = createFileRoute('/_app/driver')({
  // The browser reads the data itself. The server only decides who may see the page.
  ssr: 'data-only',
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.driver')),
  pendingComponent: () => <DriverSkeleton profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })} />,
  component: Driver,
})

function Driver() {
  const { profile, supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  // The guard lets nobody in without one. It is missing for a moment while somebody signs out.
  if (!profile) return <DriverSkeleton profile={null} />
  return (
    <DriverShell profile={profile} supportPhone={supportPhone}>
      <Outlet />
    </DriverShell>
  )
}
