import { bannerCouponsQuery, bannersQuery, centerStoresQuery, townTradesQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute } from '@tanstack/react-router'

import { shopSectionsQuery } from '../../features/browse/use-town-shop'
import { HomePage } from '../../features/home/home-page'

export const Route = createFileRoute('/_town/')({
  loader: async ({ context }) => {
    const client = getPublicClient(context.site.supabase())
    if (!context.place) return
    await prefetchPage(context.queryClient, [
      centerStoresQuery(client, context.place.centerId), shopSectionsQuery(client), bannersQuery(client), bannerCouponsQuery(client),
      townTradesQuery(client, context.place.centerId),
    ])
  },
  component: HomePage,
})
