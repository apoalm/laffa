import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute } from '@tanstack/react-router'

import { CartPage } from '../features/cart/cart-page'
import { townsQuery } from '../features/place/place'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/cart')({
  // The server does not know the cart, only the town.
  loader: ({ context }) => prefetchPage(context.queryClient, [townsQuery(getPublicClient(context.site.supabase()))]),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('cart.title')),
  component: CartPage,
})
