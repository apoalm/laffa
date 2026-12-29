import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, test, vi } from 'vitest'

import type { LaffaClient } from './client'
import {
  acceptOrder, confirmReturn, doneOrdersQuery, openOrdersQuery, type OrderStatus, orderQuery, orderTab, rejectOrder, watchOrders,
} from './orders'
import { createStubClient } from './stub-client'

const row = (more: object = {}) => ({
  id: 'o', number: 1042, status: 'pending', customer_name: 'منى أحمد', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', items_total_cents: 25200,
  created_at: '2026-12-24T10:00:00Z', accepted_at: null, prep_minutes: null, driver_name: null, driver_phone: null, is_returnable: false,
  returned_at: null, failure: null, status_reason: null, ...more,
})
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

test.each<[OrderStatus, boolean, string | null, string]>([
  ['pending', true, null, 'new'],
  ['accepted', true, null, 'active'],
  ['driver_assigned', true, null, 'active'],
  ['picked_up', true, null, 'active'],
  ['failed', true, null, 'active'],
  ['failed', true, '2026-12-24T10:00:00Z', 'done'],
  ['failed', false, null, 'done'],
  ['delivered', true, null, 'done'],
  ['rejected', true, null, 'done'],
  ['cancelled', true, null, 'done'],
])('%s, returnable %s, returned %s: %s', (status, isReturnable, returnedAt, tab) =>
  expect(orderTab({ status, isReturnable, returnedAt })).toBe(tab))

describe('reading orders', () => {
  it('reads what is open, and keeps asking while nobody looks', async () => {
    const { client, calls } = createStubClient(({ path }) => ({ body: path === 'orders' ? [row({ driver_name: 'محمود', driver_phone: '+201000000002', items: [{ count: 3 }] })] : [] }))
    const query = openOrdersQuery(client, 's')
    await expect(read(query)).resolves.toMatchObject([
      { number: 1042, customerName: 'منى أحمد', itemCount: 3, totalCents: 25200, zone: { nameEn: 'El Hamra' }, driver: { name: 'محمود' } },
    ])
    expect(calls[0]?.query).toMatchObject({ store_id: 'eq.s', order: 'created_at.asc,id.asc' })
    expect(query).toMatchObject({ refetchInterval: 15_000, refetchIntervalInBackground: true })
  })

  it('reads one order with its items and options', async () => {
    const item = { id: 2, name: 'كباب', pieces: null, grams: 750, options: [{ group: 'الفرم', name: 'ناعم', price_cents: 0 }, 'broken'], line_total_cents: 36000, position: 2 }
    const { client } = createStubClient({
      body: row({ note: 'بسرعة', items_original_cents: 30000, items_discount_cents: 4800, offer_discount_cents: 0, items: [item, { ...item, id: 1, options: null, position: 1 }] }),
    })
    await expect(read(orderQuery(client, 'o'))).resolves.toMatchObject({
      note: 'بسرعة', originalCents: 30000, itemsDiscountCents: 4800, itemCount: 2,
      items: [{ id: 1, options: [] }, { id: 2, grams: 750, options: [{ group: 'الفرم', name: 'ناعم' }] }],
    })
  })

  it('reads the prescription, and the note that its driver does not see', async () => {
    const item = { id: 1, name: 'Augmentin', pieces: 1, grams: null, options: [], line_total_cents: 18500, position: 1, prescription_path: 'prescription/1.webp' }
    const { client } = createStubClient({
      body: row({ note: null, private_note: { note: 'للأطفال' }, items: [item, { ...item, id: 2, name: 'Panadol', position: 2, prescription_path: null }] }),
    })
    await expect(read(orderQuery(client, 'o'))).resolves.toMatchObject({
      note: 'للأطفال', prescriptionPaths: ['prescription/1.webp'], items: [{ name: 'Augmentin', needsPrescription: true }, { name: 'Panadol', needsPrescription: false }],
    })
    const { client: other } = createStubClient({ body: row({ note: 'بسرعة', private_note: null, items: [{ ...item, prescription_path: null }] }) })
    await expect(read(orderQuery(other, 'o'))).resolves.toMatchObject({ note: 'بسرعة', prescriptionPaths: [] })
  })

  it('says why the store or Laffa called it off', async () => {
    const reasonOf = async (more: object) =>
      (await read<{ reason: string | null }>(orderQuery(createStubClient({ body: row({ items: [], ...more }) }).client, 'o'))).reason
    await expect(reasonOf({ status: 'rejected', status_reason: 'الأصناف خلصت', cancel_reason: null })).resolves.toBe('الأصناف خلصت')
    await expect(reasonOf({ status: 'cancelled', cancel_reason: { reason: 'مفيش مندوب متاح' } })).resolves.toBe('مفيش مندوب متاح')
    await expect(reasonOf({ status: 'cancelled', cancel_reason: null })).resolves.toBeNull()
  })

  it('never asks for what a merchant may not see', async () => {
    const { client, calls } = createStubClient({ body: [] })
    await read(openOrdersQuery(client, 's'))
    await read(orderQuery(client, 'o')).catch(() => {})
    await new QueryClient().fetchInfiniteQuery(doneOrdersQuery(client, 's'))
    expect(calls.map(({ path }) => path)).toEqual(['orders', 'prescription_requests', 'orders', 'orders', 'prescription_requests'])
    for (const { query } of calls) expect(query.select).not.toMatch(/order_contacts|order_payments|customer_id/)
  })

  it('goes on after the last order of a page', () => {
    const { getNextPageParam } = doneOrdersQuery(createStubClient().client, 's')
    const page = (length: number) => Array.from({ length }, (_, index) => ({ createdAt: `t${index}` })) as never[]
    expect(getNextPageParam(page(30), [], null, [])).toBe('t29')
    expect(getNextPageParam(page(29), [], null, [])).toBeNull()
  })

  it('says that an order does not exist', async () => {
    const missing = { status: 406, body: { code: 'PGRST116', message: 'no rows' } }
    const { client } = createStubClient(({ path }) => (path === 'orders' ? missing : { body: [] }))
    await expect(read(orderQuery(client, 'o'))).rejects.toMatchObject({ code: 'order_not_found' })
  })
})

it('answers orders through the database', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await acceptOrder(client, 'o', 20)
  await rejectOrder(client, 'o', 'الأصناف خلصت')
  await confirmReturn(client, 'o')
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/accept_order', { p_order_id: 'o', p_prep_minutes: 20 }],
    ['rpc/reject_order', { p_order_id: 'o', p_reason: 'الأصناف خلصت' }],
    ['rpc/confirm_return', { p_order_id: 'o' }],
  ])
  const late = createStubClient({ status: 400, body: { code: 'P0001', message: 'order_changed' } })
  await expect(acceptOrder(late.client, 'o', 20)).rejects.toMatchObject({ code: 'order_changed' })
})

it('calls back for a change, and for what came while the connection was gone', () => {
  let change = () => {}
  let status: (next: string) => void = () => {}
  const channel = {
    on: vi.fn((_event: string, _filter: object, listener: () => void) => ((change = listener), channel)),
    subscribe: vi.fn((listener: typeof status) => ((status = listener), channel)),
  }
  const client = { channel: vi.fn(() => channel), removeChannel: vi.fn(async () => 'ok') }
  const onChange = vi.fn()
  const onChat = vi.fn()
  const stop = watchOrders(client as unknown as LaffaClient, 's', onChange, onChat)
  expect(channel.on.mock.calls[0]?.[1]).toEqual({ event: '*', schema: 'public', table: 'orders', filter: 'store_id=eq.s' })

  status('SUBSCRIBED')
  change()
  status('CHANNEL_ERROR')
  expect(onChange).toHaveBeenCalledTimes(2)
  expect(onChat).toHaveBeenCalledTimes(2)
  // The next message comes at once, and the lists wait for more.
  change()
  expect([onChange.mock.calls.length, onChat.mock.calls.length]).toEqual([2, 3])
  status('SUBSCRIBED')
  expect(onChange).toHaveBeenCalledTimes(3)
  stop()
  expect(client.removeChannel).toHaveBeenCalledWith(channel)
})
