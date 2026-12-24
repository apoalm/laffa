import { createFileRoute, Outlet } from '@tanstack/react-router'

import { AdminShell, AdminSkeleton } from '../../../features/admin/shell/admin-shell'
import { pageTitle } from '../../../lib/head'

/** Around every page of the dashboard. */
export const Route = createFileRoute('/_app/admin')({
  // The browser reads the data itself. The server only decides who may see the page.
  ssr: 'data-only',
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.admin')),
  pendingComponent: () => <AdminSkeleton profile={useProfile()} />,
  component: Admin,
})

const useProfile = () => Route.useRouteContext({ select: (context) => context.bootstrap.profile })

function Admin() {
  return (
    <AdminShell profile={useProfile()}>
      <Outlet />
    </AdminShell>
  )
}
