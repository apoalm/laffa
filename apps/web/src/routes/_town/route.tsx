import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, Navigate, Outlet, redirect } from '@tanstack/react-router'

import { ComingSoonPage } from '../../features/place/coming-soon-page'
import { findPlace, townSearch, townsQuery } from '../../features/place/place'
import { usePlace } from '../../features/place/use-place'
import { ShopShell } from '../../features/shell/shop-shell'

/** Around the pages that show what a town has. */
export const Route = createFileRoute('/_town')({
  beforeLoad: ({ context, location }) => {
    if (!context.place) throw redirect({ to: '/town', search: townSearch(location.href) })
  },
  loader: async ({ context, location }) => {
    const towns = townsQuery(getPublicClient(context.site.supabase()))
    await prefetchPage(context.queryClient, [towns])
    const known = context.queryClient.getQueryData(towns.queryKey)
    if (known && !findPlace(known, context.place).center) throw redirect({ to: '/town', search: townSearch(location.href) })
  },
  component: Town,
})

function Town() {
  const { towns, center } = usePlace()
  if (center?.status === 'active') return <Outlet />
  if (center) return <ComingSoonPage />
  // It was hidden while the page was open.
  if (towns.data) return <Navigate to="/town" />
  return (
    <ShopShell header="home">
      {towns.isError ? (
        <LoadFailed error={towns.error} isRetrying={towns.isFetching} onRetry={() => void towns.refetch()} />
      ) : (
        <Loading />
      )}
    </ShopShell>
  )
}
