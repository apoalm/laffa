import { storeQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { z } from 'zod'

import { townsQuery } from '../features/place/place'
import { StoreGone, StorePage } from '../features/store/store-page'
import { ownDescription, ownName } from '../lib/names'
import { pageTitle } from '../lib/head'

/** Opens without a town, so that a link can be shared. */
export const Route = createFileRoute('/stores/$storeId/')({
  // The item that is open.
  validateSearch: z.object({ item: z.string().optional().catch(undefined) }),
  loader: async ({ context, params }) => {
    const client = getPublicClient(context.site.supabase())
    const query = storeQuery(client, params.storeId)
    await prefetchPage(context.queryClient, [query, townsQuery(client)])
    const store = context.queryClient.getQueryData(query.queryKey)
    if (store === null) throw notFound()
    return store ? { name: store.name, nameEn: store.nameEn, description: store.description, descriptionEn: store.descriptionEn } : null
  },
  head: ({ match, loaderData }) => {
    if (!loaderData) return {}
    const { locale } = match.context.bootstrap
    const { meta } = pageTitle(locale, () => ownName(locale, loaderData))
    const description = ownDescription(locale, loaderData)
    return { meta: description ? [...meta, { name: 'description', content: description }] : meta }
  },
  component: StoreRoute,
  notFoundComponent: StoreGone,
})

function StoreRoute() {
  const { storeId } = Route.useParams()
  const { item } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <StorePage
      id={storeId}
      itemId={item}
      // Going back closes the item. Closing it must not leave it in the history.
      onOpenItem={(next) => void navigate({ search: { item: next }, replace: next === undefined, resetScroll: false })}
    />
  )
}
