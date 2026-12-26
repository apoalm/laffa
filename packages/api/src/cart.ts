import { AppError, type OrderStatus, type Quote, type QuoteItem, quoteSchema } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, requireUser, send } from './client'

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

type NewOrder = {
  /** Who is ordering, as the page knows it. */
  userId: string
  /** Of the cart. The same one never makes two orders. */
  requestId: string
  storeId: string
  items: QuoteItem[]
  addressId: string
  note: string
  /** What the customer saw and agreed to. The database refuses with "price_changed" if it is another amount by now. */
  totalCents: number
}

/** Returns the id of the order. Sending it again after a lost answer is safe. */
export async function placeOrder(client: LaffaClient, order: NewOrder): Promise<string> {
  await requireUser(client, order.userId)
  const { data } = await send(
    client.rpc('place_order', {
      p_request_id: order.requestId,
      p_store_id: order.storeId,
      p_items: order.items.map(toItem),
      p_address_id: order.addressId,
      p_note: order.note,
      p_total_cents: order.totalCents,
    }),
  )
  return data as string
}

/** The order that a request made, if it got through after all. */
export async function findOrderByRequest(
  client: LaffaClient,
  userId: string,
  requestId: string,
): Promise<{ id: string; status: OrderStatus } | null> {
  const { data } = await send(client.from('orders').select('id, status').eq('customer_id', userId).eq('request_id', requestId).maybeSingle())
  return data
}
