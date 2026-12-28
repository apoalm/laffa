import { ADDRESSES_KEY, orderQuoteQuery, PLACES_KEY, quoteQuery } from '@laffa/api'
import { AppError, type CartLine, type OrderQuote, type Quote, toQuoteItems } from '@laffa/shared'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query'
import { useEffect } from 'react'

import { usePlace } from '../place/use-place'
import { useCart, useDiscount } from './cart-store'

type PricedLine = Quote['lines'][number]
export type Problem = NonNullable<PricedLine['problem']>

/**
 * What the cart costs, from the database. The last answer stays while a new one is on its way or did not come:
 * then it is old, and nobody may take it for the price of this cart. The delivery is to the area of the header, or
 * to the one of the address of an order. Only an order knows its customer, and what Laffa takes off for them.
 */
export function useCartQuote(order?: { zoneId: number | null; userId: string | null }) {
  const { cart } = useCart()
  const discount = useDiscount()
  const client = useSupabase()
  const publicClient = usePublicClient()
  const { place, zone } = usePlace()
  const queryClient = useQueryClient()
  const storeId = cart?.storeId ?? ''
  const wanted = order === undefined ? (zone?.id ?? null) : order.zoneId
  const priced = {
    storeId,
    items: toQuoteItems(cart),
    // An area of another town has no price here.
    zoneId: cart && place?.centerId === cart.centerId ? wanted : null,
  }
  const userId = order?.userId ?? null
  const options = userId === null ? quoteQuery(publicClient, priced) : orderQuoteQuery(client, { ...priced, ...discount, userId })
  const query = useQuery({
    ...(options as UseQueryOptions<Quote | OrderQuote>),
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
  const laffa = quote && 'cashDueCents' in quote ? (quote as OrderQuote) : null

  /** The line as the database has it. Its price counts only while the answer is about this very cart. */
  function lineOf(line: CartLine): { priced: PricedLine | undefined; problem: Problem | null; needsPrescription: boolean } {
    // Whatever its amount is by now. The card for the photo must not come and go with each press.
    const needsPrescription = quote?.lines.some((one) => one.productId === line.productId && one.needsPrescription) ?? false
    if (!isOld) {
      const priced = quote?.lines[cart?.lines.indexOf(line) ?? -1]
      return { priced, problem: priced?.problem ?? null, needsPrescription }
    }
    // Lines may have moved since. A problem stays in sight, so that the page does not flicker.
    const last = quote?.lines.find(
      (one) => one.productId === line.productId && one.pieces === (line.pieces ?? null) && one.grams === (line.grams ?? null),
    )
    return { priced: undefined, problem: last?.problem ?? null, needsPrescription }
  }

  return {
    quote,
    /** The same with what Laffa takes off. Null for a guest, and outside of an order. */
    laffa,
    /** What the customer pays in cash. */
    dueCents: laffa?.cashDueCents ?? quote?.totalCents ?? 0,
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
