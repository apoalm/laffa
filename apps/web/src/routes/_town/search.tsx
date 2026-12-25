import { centerStoresQuery, searchProductsQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { SearchPage, SHOWN } from '../../features/browse/search-page'
import { shopSectionsQuery } from '../../features/browse/use-town-shop'
import { pageTitle } from '../../lib/head'

export const Route = createFileRoute('/_town/search')({
  // A link with ?q=123 gives a number.
  validateSearch: z.object({
    q: z.coerce.string().max(60).optional().catch(undefined),
    show: z.enum(SHOWN).optional().catch(undefined),
  }),
  loaderDeps: ({ search: { q = '' } }) => ({ q }),
  loader: async ({ context, deps }) => {
    const client = getPublicClient(context.site.supabase())
    if (!context.place) return
    const { centerId } = context.place
    await prefetchPage(context.queryClient, [
      centerStoresQuery(client, centerId), shopSectionsQuery(client), searchProductsQuery(client, centerId, deps.q),
    ])
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('browse.search')),
  component: Results,
})

function Results() {
  const { q = '', show = 'all' } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SearchPage
      query={q}
      shown={show}
      onShow={(next) => void navigate({ search: (old) => ({ ...old, show: next === 'all' ? undefined : next }), replace: true, resetScroll: false })}
      onClear={() => void navigate({ search: {}, replace: true })}
    />
  )
}
