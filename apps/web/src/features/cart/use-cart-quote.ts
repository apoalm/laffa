import { quoteQuery } from '@laffa/api'
import { toQuoteItems } from '@laffa/shared'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { usePlace } from '../place/use-place'
import { useCart } from './cart-store'

/** What the cart costs, from the database. While a new answer is on its way, `isPlaceholderData` says that this is the old one. */
export function useCartQuote() {
  const { cart } = useCart()
  const { place, zone } = usePlace()
  return useQuery({
    ...quoteQuery(usePublicClient(), {
      storeId: cart?.storeId ?? '',
      items: toQuoteItems(cart),
      // An area of another town has no price here.
      zoneId: cart && place?.centerId === cart.centerId ? (zone?.id ?? null) : null,
    }),
    enabled: cart !== null,
    placeholderData: keepPreviousData,
    // Offers end and stores close while the page is open.
    refetchInterval: 60_000,
  })
}
