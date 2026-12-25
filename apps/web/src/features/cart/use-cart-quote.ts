import { ADDRESSES_KEY, PLACES_KEY, quoteQuery } from '@laffa/api'
import { AppError, type CartLine, type Quote, toQuoteItems } from '@laffa/shared'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { usePlace } from '../place/use-place'
import { useCart } from './cart-store'

type PricedLine = Quote['lines'][number]
export type Problem = NonNullable<PricedLine['problem']>

/**
 * What the cart costs, from the database. The last answer stays while a new one is on its way or did not come:
 * then it is old, and nobody may take it for the price of this cart. The delivery is to the area of the header, or
 * to the one of the address.
 */
export function useCartQuote(addressZoneId?: number | null) {
  const { cart } = useCart()
  const { place, zone } = usePlace()
  const queryClient = useQueryClient()
  const storeId = cart?.storeId ?? ''
  const wanted = addressZoneId === undefined ? (zone?.id ?? null) : addressZoneId
  const options = quoteQuery(usePublicClient(), {
    storeId,
    items: toQuoteItems(cart),
    // An area of another town has no price here.
    zoneId: cart && place?.centerId === cart.centerId ? wanted : null,
  })
  const query = useQuery({
    ...options,
    enabled: cart !== null,
    // The numbers of another store say nothing about this one.
    placeholderData: (last, lastQuery) => (lastQuery?.queryKey[1] === storeId ? last : undefined),
    // Offers end and stores close while the page is open.
    refetchInterval: 60_000,
  })
  const code = query.error instanceof AppError ? query.error.code : null

  // An admin closed the area. Once the page knows, it asks for another one, and the price comes without it.
  const isZoneClosed = code === 'zone_not_available'
  useEffect(() => {
    if (!isZoneClosed) return
    void queryClient.invalidateQueries({ queryKey: PLACES_KEY })
    void queryClient.invalidateQueries({ queryKey: ADDRESSES_KEY })
  }, [isZoneClosed, query.errorUpdatedAt, queryClient])

  const isGone = code === 'store_not_available'
  const quote = isGone ? undefined : query.data
  const isOld = query.isPlaceholderData || query.isError

  /** The line as the database has it. Its price counts only while the answer is about this very cart. */
  function lineOf(line: CartLine): { priced: PricedLine | undefined; problem: Problem | null } {
    if (!isOld) {
      const priced = quote?.lines[cart?.lines.indexOf(line) ?? -1]
      return { priced, problem: priced?.problem ?? null }
    }
    // Lines may have moved since. A problem stays in sight, so that the page does not flicker.
    const last = quote?.lines.find(
      (one) => one.productId === line.productId && one.pieces === (line.pieces ?? null) && one.grams === (line.grams ?? null),
    )
    return { priced: undefined, problem: last?.problem ?? null }
  }

  return {
    quote,
    isOld,
    /** The numbers of what is on the page now are on their way. */
    isLoading: query.isPending || query.isPlaceholderData,
    lineOf,
    isGone,
    failure:
      query.isError && !isZoneClosed ? { error: query.error, isRetrying: query.isFetching, onRetry: () => void query.refetch() } : null,
  }
}

export type CartQuote = ReturnType<typeof useCartQuote>
