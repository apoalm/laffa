import { storeQuery, storeReviewsQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, notFound } from '@tanstack/react-router'

import { ReviewsPage } from '../features/store/reviews-page'
import { StoreGone } from '../features/store/store-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/stores/$storeId/reviews')({
  loader: async ({ context, params }) => {
    const client = getPublicClient(context.site.supabase())
    const query = storeQuery(client, params.storeId)
    await prefetchPage(context.queryClient, [query, storeReviewsQuery(client, params.storeId)])
    if (context.queryClient.getQueryData(query.queryKey) === null) throw notFound()
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('review.list')),
  component: Reviews,
  notFoundComponent: StoreGone,
})

function Reviews() {
  return <ReviewsPage id={Route.useParams().storeId} />
}
