import { storeQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, notFound, useLocation, useRouter } from '@tanstack/react-router'
import { z } from 'zod'

import { townsQuery } from '../features/place/place'
import { StoreGone, StorePage } from '../features/store/store-page'
import { ownDescription, ownName } from '../lib/names'
import { pageTitle } from '../lib/head'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** An item that was opened from the page of its store. */
    isItemOpenedHere?: boolean
  }
}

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
  const router = useRouter()
  const isOpenedHere = useLocation({ select: ({ state }) => state.isItemOpenedHere === true })

  function openItem(next: string | undefined) {
    if (next) return void navigate({ search: { item: next }, state: { isItemOpenedHere: true }, resetScroll: false })
    // The way back is the page before. An item from a link has none, and stays out of the history.
    if (isOpenedHere) return router.history.back()
    void navigate({ search: {}, replace: true, resetScroll: false })
  }

  return (
    <StorePage
      id={storeId}
      itemId={item}
      onOpenItem={openItem}
    />
  )
}
