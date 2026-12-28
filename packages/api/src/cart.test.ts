import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { findOrderByRequest, orderQuoteQuery, placeOrder, quoteQuery } from './cart'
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

describe('what a customer pays', () => {
  const laffa = {
    ...answer, coupon: { code: 'LAFFA20', problem: null, discount_cents: 500, min_order_cents: 0, missing_cents: 0 }, wallet_balance_cents: 3000,
    wallet_cents: 3000, cash_due_cents: 500,
  }
  const wanted = { ...cart, userId: 'user-1', couponCode: 'LAFFA20', usesWallet: true }

  it('is asked with the coupon and the wallet', async () => {
    const { client, calls } = createStubClient({ body: laffa })
    await expect(new QueryClient().fetchQuery(orderQuoteQuery(client, wanted))).resolves.toMatchObject({
      totalCents: 4000, coupon: { code: 'LAFFA20', problem: null, discountCents: 500, minOrderCents: 0, missingCents: 0 }, walletBalanceCents: 3000,
      walletCents: 3000, cashDueCents: 500,
    })
    expect(calls).toMatchObject([{ path: 'rpc/quote_order', body: { p_store_id: 's', p_zone_id: 3, p_coupon_code: 'LAFFA20', p_use_wallet: true } }])
  })

  it('may be without both', async () => {
    const { client, calls } = createStubClient({ body: { ...laffa, coupon: null, wallet_cents: 0, cash_due_cents: 4000 } })
    const quote = await new QueryClient().fetchQuery(orderQuoteQuery(client, { ...wanted, couponCode: null, usesWallet: false, zoneId: null }))
    expect(quote.coupon).toBeNull()
    expect(calls[0]?.body).toEqual({ p_store_id: 's', p_items: expect.any(Array), p_use_wallet: false })
  })

  it.each([['cash_due_cents', undefined], ['coupon', { ...laffa.coupon, problem: 'something_new' }]])('is not guessed when %s makes no sense', async (key, value) => {
    const { client } = createStubClient({ body: { ...laffa, [key]: value } })
    await expect(new QueryClient().fetchQuery(orderQuoteQuery(client, wanted))).rejects.toMatchObject({ code: 'unknown' })
  })

  it('is another answer for each code, and for each customer', () => {
    const { client } = createStubClient({ body: laffa })
    const keys = [wanted, { ...wanted, couponCode: null }, { ...wanted, usesWallet: false }, { ...wanted, userId: 'user-2' }]
    expect(new Set(keys.map((one) => JSON.stringify(orderQuoteQuery(client, one).queryKey))).size).toBe(4)
  })
})

describe('placing an order', () => {
  const order = {
    ...cart, userId: 'user-1', requestId: 'r', addressId: 'a', note: 'بسرعة', totalCents: 4000, couponCode: null, walletCents: 0,
    prescriptionPath: null,
  }

  it('sends the total that the customer saw, and no other price', async () => {
    const { client, calls } = createStubClient({ body: 'order-1' })
    await expect(placeOrder(client, order)).resolves.toBe('order-1')
    expect(calls).toEqual([
      expect.objectContaining({
        path: 'rpc/place_order',
        body: {
          p_request_id: 'r', p_store_id: 's', p_address_id: 'a', p_note: 'بسرعة', p_total_cents: 4000, p_wallet_cents: 0,
          p_items: [{ product_id: 'p', option_ids: ['o'], pieces: 2 }, { product_id: 'q', option_ids: [], grams: 250 }],
        },
      }),
    ])
  })

  it('sends the coupon and the wallet along', async () => {
    const { client, calls } = createStubClient({ body: 'order-1' })
    await placeOrder(client, { ...order, couponCode: 'LAFFA20', walletCents: 3000, totalCents: 500 })
    expect(calls[0]?.body).toMatchObject({ p_coupon_code: 'LAFFA20', p_wallet_cents: 3000, p_total_cents: 500 })
  })

  it('sends the photo of the prescription along', async () => {
    const { client, calls } = createStubClient({ body: 'order-1' })
    await placeOrder(client, { ...order, prescriptionPath: 'prescription/1.webp' })
    expect(calls[0]?.body).toMatchObject({ p_prescription_path: 'prescription/1.webp' })
  })

  it('never orders for the next person at this device', async () => {
    const { client, calls } = createStubClient({ body: 'order-1' }, 'user-2')
    await expect(placeOrder(client, order)).rejects.toMatchObject({ code: 'not_authenticated' })
    expect(calls).toEqual([])
  })

  it('passes on why it was refused', async () => {
    const { client } = createStubClient({ status: 400, body: { code: 'P0001', message: 'price_changed' } })
    await expect(placeOrder(client, order)).rejects.toMatchObject({ code: 'price_changed' })
  })

  it('finds an order whose answer got lost, or says that there is none', async () => {
    const found = createStubClient({ body: [{ id: 'order-1', status: 'pending' }] })
    await expect(findOrderByRequest(found.client, 'user-1', 'r')).resolves.toEqual({ id: 'order-1', status: 'pending' })
    expect(found.calls[0]).toMatchObject({ path: 'orders', query: { request_id: 'eq.r', customer_id: 'eq.user-1' } })
    await expect(findOrderByRequest(createStubClient({ body: [] }).client, 'user-1', 'r')).resolves.toBeNull()
  })
})
