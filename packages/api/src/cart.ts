import { AppError, type Quote, type QuoteItem, quoteSchema } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'

export const QUOTE_KEY = ['quote']

const toItem = ({ productId, optionIds, ...amount }: QuoteItem) => ({ product_id: productId, option_ids: optionIds, ...amount })

/** What a cart costs now, and which of its lines cannot be ordered. Without an area there is no delivery fee. */
export function quoteQuery(
  client: LaffaClient,
  { storeId, items, zoneId }: { storeId: string; items: QuoteItem[]; zoneId: number | null },
) {
  return queryOptions({
    queryKey: [...QUOTE_KEY, storeId, items, zoneId],
    async queryFn(): Promise<Quote> {
      const { data } = await send(
        client.rpc('quote_cart', { p_store_id: storeId, p_items: items.map(toItem), ...(zoneId !== null && { p_zone_id: zoneId }) }),
      )
      const quote = quoteSchema.safeParse(data)
      if (!quote.success) throw new AppError('unknown', { cause: quote.error })
      return quote.data
    },
  })
}
