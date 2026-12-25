import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { quoteQuery } from './cart'
import { createStubClient } from './stub-client'

const answer = {
  state: 'open', lines: [], items_original_cents: 2500, items_discount_cents: 0, order_offer_id: null, offer_discount_cents: 0,
  items_total_cents: 2500, delivery_fee_cents: 1500, total_cents: 4000, min_order_cents: 0, max_order_cents: 100000, is_below_min: false,
  is_over_max: false, next_offer: null,
}
const cart = { storeId: 's', items: [{ productId: 'p', optionIds: ['o'], pieces: 2 }, { productId: 'q', optionIds: [], grams: 250 }], zoneId: 3 }

it('asks what a cart costs, and sends no price', async () => {
  const { client, calls } = createStubClient({ body: answer })
  await expect(new QueryClient().fetchQuery(quoteQuery(client, cart))).resolves.toMatchObject({ totalCents: 4000, deliveryFeeCents: 1500 })
  expect(calls).toMatchObject([
    {
      path: 'rpc/quote_cart',
      body: { p_store_id: 's', p_zone_id: 3, p_items: [{ product_id: 'p', option_ids: ['o'], pieces: 2 }, { product_id: 'q', option_ids: [], grams: 250 }] },
    },
  ])
})

it('leaves the area out until there is one', async () => {
  const { client, calls } = createStubClient({ body: answer })
  await new QueryClient().fetchQuery(quoteQuery(client, { ...cart, zoneId: null }))
  expect(calls[0]?.body).not.toHaveProperty('p_zone_id')
})

it('fails on an answer without a total, instead of showing one that is none', async () => {
  const { client } = createStubClient({ body: { ...answer, total_cents: undefined } })
  await expect(new QueryClient().fetchQuery(quoteQuery(client, cart))).rejects.toMatchObject({ code: 'unknown' })
})

it('passes on why there is no price', async () => {
  const { client } = createStubClient({ status: 400, body: { code: 'P0001', message: 'store_not_available' } })
  await expect(new QueryClient().fetchQuery(quoteQuery(client, cart))).rejects.toMatchObject({ code: 'store_not_available' })
})
