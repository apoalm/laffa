import { createFileRoute, Outlet } from '@tanstack/react-router'

import { MerchantShell, MerchantSkeleton } from '../../../features/merchant/shell/merchant-shell'
import { pageTitle } from '../../../lib/head'

/** Around every page of the dashboard. */
export const Route = createFileRoute('/_app/merchant')({
  // The browser reads the data itself. The server only decides who may see the page.
  ssr: 'data-only',
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('areas.merchant')),
  pendingComponent: () => <MerchantSkeleton />,
  component: Merchant,
})

function Merchant() {
  const profile = Route.useRouteContext({ select: (context) => context.bootstrap.profile })
  // The guard lets nobody in without one. It is missing for a moment while somebody signs out.
  if (!profile) return <MerchantSkeleton />
  return (
    <MerchantShell userId={profile.id}>
      <Outlet />
    </MerchantShell>
  )
}
