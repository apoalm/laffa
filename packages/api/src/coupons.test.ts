import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { bannerCouponsQuery, couponsQuery, saveCoupon } from './coupons'
import { createStubClient } from './stub-client'

const coupon = {
  id: 1, code: 'LAFFA20', discount_type: 'percent', percent: 20, amount_cents: null, max_discount_cents: 4000, min_order_cents: 0,
  starts_at: '2026-12-01T00:00:00Z', ends_at: null, max_uses: 100, max_uses_per_customer: 1, first_order_only: false, center_id: null, section_id: null,
  is_active: true,
}
const values = { code: 'LAFFA20' } as Parameters<typeof saveCoupon>[1]['values']

it('reads every coupon with what it cost', async () => {
  const { client, calls } = createStubClient(({ path }) =>
    path === 'coupons' ? { body: [{ ...coupon, id: 2, code: 'NEW' }, coupon] } : { body: [{ coupon_id: 1, uses: 34, cost_cents: 119_000, sales_cents: 680_000 }] },
  )
  await expect(new QueryClient().fetchQuery(couponsQuery(client))).resolves.toMatchObject([
    { id: 2, uses: 0, costCents: 0, salesCents: 0 }, { id: 1, code: 'LAFFA20', uses: 34, costCents: 119_000, salesCents: 680_000 },
  ])
  expect(calls.find(({ path }) => path === 'coupons')?.query).toMatchObject({ order: 'created_at.desc,id.desc' })
})

it('reads the coupons of the banners without what they cost', async () => {
  const { client, calls } = createStubClient({ body: [coupon] })
  await expect(new QueryClient().fetchQuery(bannerCouponsQuery(client))).resolves.toEqual([coupon])
  expect(calls.map(({ path }) => path)).toEqual(['coupons'])
})

it('saves a new one, or changes one', async () => {
  const { client, calls } = createStubClient({ body: { id: 7 } })
  await expect(saveCoupon(client, { values })).resolves.toBe(7)
  await saveCoupon(client, { id: 7, values })
  expect(calls).toMatchObject([{ method: 'POST', path: 'coupons', body: values }, { method: 'PATCH', path: 'coupons', query: { id: 'eq.7' }, body: values }])
})

it('says that a code is taken', async () => {
  const { client } = createStubClient({ status: 409, body: { code: '23505', message: 'duplicate key value' } })
  await expect(saveCoupon(client, { values })).rejects.toMatchObject({ code: 'coupon_code_taken' })
  const used = createStubClient({ status: 400, body: { code: 'P0001', message: 'coupon_used' } })
  await expect(saveCoupon(used.client, { id: 7, values })).rejects.toMatchObject({ code: 'coupon_used' })
})
