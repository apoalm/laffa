import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import {
  adminCancelOrder, adminDoneOrdersQuery, adminOpenOrdersQuery, adminOrderByNumberQuery, adminOrderQuery, assignOrder, centerDriversQuery, releaseOrder,
  watchAllOrders,
} from './admin-orders'
import type { LaffaClient } from './client'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>

const row = (more: object = {}) => ({
  id: ID, number: 1042, status: 'accepted', store_name: 'مشويات', store_name_en: 'Grills', customer_name: 'منى أحمد', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  created_at: '2026-12-24T10:00:00Z', center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, offer: { created_at: '2026-12-24T10:02:00Z' }, ...more,
})
const SUMMARY = {
  id: ID, number: 1042, status: 'accepted', storeName: 'مشويات', storeNameEn: 'Grills', customerName: 'منى أحمد', zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
  center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' }, createdAt: '2026-12-24T10:00:00Z', offeredAt: '2026-12-24T10:02:00Z',
}
const step = (id: number, from_status: string | null, to_status: string, more: object = {}) => ({
  id, from_status, to_status, driver_id: null, actor_id: 'someone', reason: null, created_at: `2026-12-24T10:0${id}:00Z`, driver: null, ...more,
})
const full = (more: object = {}) => row({
  customer_id: 'c-1', driver_id: null, store_phone: '0880000001', store_address: 'شارع الجيش', driver_name: null, driver_phone: null, note: 'رنّ عليا', failure: null,
  is_returnable: false, cancel_reason: null, prep_minutes: 20, items_total_cents: 25_200, delivery_fee_cents: 1500, payment: { cash_due_cents: 26_700 },
  contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3' },
  items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [], line_total_cents: 25_200, position: 1 }],
  history: [step(2, 'pending', 'accepted', { actor_id: 'm-1' }), step(1, null, 'pending', { actor_id: 'c-1' })],
  ...more,
})
/** Answers the order, and how many the customer did not take before. */
const stubOrder = (order: object | null, failed = 0) =>
  createStubClient(({ method }) => method === 'HEAD' ? { headers: { 'content-range': `*/${failed}` } } : { body: order ? [order] : [] })

describe('the orders of every store', () => {
  it('reads what is not over, the oldest first, with the time when drivers were offered it', async () => {
    const { client, calls } = createStubClient({ body: [row(), row({ status: 'pending', offer: null })] })
    await expect(read(adminOpenOrdersQuery(client))).resolves.toEqual([SUMMARY, { ...SUMMARY, status: 'pending', offeredAt: null }])
    expect(calls[0]).toMatchObject({
      path: 'orders', query: { status: 'in.(pending,accepted,driver_assigned,picked_up)', order: 'created_at.asc,id.asc' },
    })
  })

  it('asks about an open order again, and not about one that is over', () => {
    const every = (status: string) => {
      const { refetchInterval } = adminOrderQuery(createStubClient().client, ID)
      return typeof refetchInterval === 'function' && refetchInterval({ state: { data: { status } } } as never)
    }
    expect(['pending', 'accepted', 'driver_assigned', 'picked_up'].map(every)).toEqual([15_000, 15_000, 15_000, 15_000])
    expect(['delivered', 'rejected', 'cancelled', 'failed'].map(every)).toEqual([false, false, false, false])
  })

  it('asks again by itself', () => {
    expect(adminOpenOrdersQuery(createStubClient().client)).toMatchObject({ refetchInterval: 15_000 })
  })

  it('reads what is over, page by page', async () => {
    const { client, calls } = createStubClient({ body: [row({ status: 'delivered', offer: null })] })
    const query = adminDoneOrdersQuery(client)
    const { pages } = await new QueryClient().fetchInfiniteQuery(query)
    expect(pages[0]).toHaveLength(1)
    expect(calls[0]?.query).toMatchObject({ status: 'in.(rejected,cancelled,delivered,failed)', order: 'created_at.desc', limit: '30' })
    const page = (length: number) => Array.from({ length }, (_, index) => ({ createdAt: `t${index}` })) as never[]
    expect(query.getNextPageParam(page(30), [], null, [])).toBe('t29')
    expect(query.getNextPageParam(page(29), [], null, [])).toBeNull()
  })

  it('finds one by its number, whatever became of it', async () => {
    const { client, calls } = createStubClient({ body: [row()] })
    await expect(read(adminOrderByNumberQuery(client, 1042))).resolves.toEqual([SUMMARY])
    expect(calls[0]?.query).toMatchObject({ number: 'eq.1042' })
    expect(calls[0]?.query.status).toBeUndefined()
  })
})

describe('one order', () => {
  it('has everybody with their phone, the money and the items', async () => {
    const { client } = stubOrder(full({ status: 'driver_assigned', driver_id: 'd-1', driver_name: 'محمود', driver_phone: '+201000000002' }))
    await expect(read(adminOrderQuery(client, ID))).resolves.toMatchObject({
      ...SUMMARY, status: 'driver_assigned', store: { phone: '0880000001', address: 'شارع الجيش' }, driver: { id: 'd-1', name: 'محمود', phone: '+201000000002' },
      contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3' }, payCents: 25_200, collectCents: 26_700, feeCents: 1500, laffaCents: 0,
      note: 'رنّ عليا', items: [{ id: 1, name: 'كفتة' }], failedBefore: 0,
    })
  })

  it('has the prescription, and the note that its driver does not see', async () => {
    const item = { id: 1, name: 'Augmentin', pieces: 1, grams: null, options: [], line_total_cents: 18_500, position: 1, prescription_path: 'prescription/1.webp' }
    const { client } = stubOrder(full({ note: null, private_note: { note: 'للأطفال' }, items: [item] }))
    await expect(read(adminOrderQuery(client, ID))).resolves.toMatchObject({ prescriptionPaths: ['prescription/1.webp'], note: 'للأطفال' })
    await expect(read(adminOrderQuery(stubOrder(full()).client, ID))).resolves.toMatchObject({ prescriptionPaths: [], note: 'رنّ عليا' })
  })

  it('counts what the customer did not take before this one', async () => {
    const { client, calls } = stubOrder(full(), 3)
    await expect(read(adminOrderQuery(client, ID))).resolves.toMatchObject({ failedBefore: 3 })
    expect(calls.find(({ method }) => method === 'HEAD')?.query).toMatchObject({ customer_id: 'eq.c-1', status: 'eq.failed', created_at: 'lt.2026-12-24T10:00:00Z' })
  })

  it('says that there is no such order, also for a link that was cut short', async () => {
    const { client, calls } = stubOrder(null)
    await expect(read(adminOrderQuery(client, ID))).rejects.toMatchObject({ code: 'order_not_found' })
    const before = calls.length
    await expect(read(adminOrderQuery(client, 'abc'))).rejects.toMatchObject({ code: 'order_not_found' })
    expect(calls).toHaveLength(before)
  })

  const events = async (history: object[], more: object = {}) =>
    (await read<{ events: { kind: string; driverName: string | null; isByLaffa: boolean; reason: string | null }[] }>(adminOrderQuery(stubOrder(full({ history, ...more })).client, ID))).events
  const named = (full_name: string, id: string) => ({ driver_id: id, driver: { full_name } })

  it('tells what happened in the order of time, and who had it', async () => {
    const all = await events([
      step(6, 'driver_assigned', 'picked_up', { ...named('حسن', 'd-2'), actor_id: 'd-2' }),
      step(5, 'accepted', 'driver_assigned', { ...named('حسن', 'd-2'), actor_id: 'admin' }),
      step(4, 'driver_assigned', 'accepted', { ...named('محمود', 'd-1'), actor_id: 'admin' }),
      step(3, 'accepted', 'driver_assigned', { ...named('محمود', 'd-1'), actor_id: 'd-1' }),
      step(2, 'pending', 'accepted', { actor_id: 'm-1' }),
      step(1, null, 'pending', { actor_id: 'c-1' }),
      step(7, 'picked_up', 'delivered', { ...named('حسن', 'd-2'), actor_id: 'd-2' }),
    ])
    expect(all.map(({ kind, driverName }) => [kind, driverName])).toEqual([
      ['pending', null], ['accepted', null], ['claimed', 'محمود'], ['released', 'محمود'], ['assigned', 'حسن'], ['picked_up', 'حسن'], ['delivered', 'حسن'],
    ])
    expect(all.some(({ isByLaffa }) => isByLaffa)).toBe(false)
  })

  it.each([
    ['delivered', 'admin', true], ['delivered', 'd-1', false], ['failed', 'admin', true], ['failed', 'd-1', false],
  ])('knows who closed it: %s by %s', async (to, actor_id, isByLaffa) => {
    const [event] = await events([step(1, 'picked_up', to, { ...named('محمود', 'd-1'), actor_id })])
    expect(event).toMatchObject({ kind: to, isByLaffa })
  })

  it('knows who called it off, and why', async () => {
    expect(await events([step(1, 'pending', 'cancelled', { actor_id: 'c-1' })])).toMatchObject([{ kind: 'cancelledByCustomer', reason: null }])
    expect(await events([step(1, 'pending', 'cancelled', { actor_id: 'admin' })], { cancel_reason: { reason: 'المحل مبيردش' } })).toMatchObject([
      { kind: 'cancelledByLaffa', reason: 'المحل مبيردش' },
    ])
    expect(await events([step(1, 'pending', 'rejected', { actor_id: 'm-1', reason: 'المحل بيقفل' })])).toMatchObject([{ kind: 'rejected', reason: 'المحل بيقفل' }])
  })
})

describe('the drivers of a center', () => {
  const driver = (id: string, is_available: boolean) => ({ is_available, profile: { id, full_name: id, phone: '+201000000002' } })

  it('puts the available ones first, and those with less to do before the others', async () => {
    const { client, calls } = createStubClient(({ path }) => {
      if (path === 'drivers') return { body: [driver('off', false), driver('busy', true), driver('free', true)] }
      if (path === 'centers') return { body: { max_open_orders_per_driver: 2 } }
      return { body: [{ id: 1, driver_id: 'busy' }, { id: 2, driver_id: 'busy' }, { id: 3, driver_id: 'off' }] }
    })
    await expect(read(centerDriversQuery(client, 7))).resolves.toEqual({
      maxOpenOrders: 2,
      drivers: [
        { id: 'free', name: 'free', phone: '+201000000002', isAvailable: true, openOrders: 0 },
        { id: 'busy', name: 'busy', phone: '+201000000002', isAvailable: true, openOrders: 2 },
        { id: 'off', name: 'off', phone: '+201000000002', isAvailable: false, openOrders: 1 },
      ],
    })
    const of = (path: string) => calls.find((call) => call.path === path)?.query
    expect(of('drivers')).toMatchObject({ center_id: 'eq.7', 'profile.status': 'eq.active', 'profile.deleted_at': 'is.null' })
    expect(of('orders')).toMatchObject({ center_id: 'eq.7', status: 'in.(driver_assigned,picked_up)' })
  })
})

it('steps in through the database, with the driver whom the admin saw', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await assignOrder(client, { orderId: 'o', driverId: 'd-2', fromDriverId: 'd-1' })
  await assignOrder(client, { orderId: 'o', driverId: 'd-2', fromDriverId: null })
  await releaseOrder(client, 'o', 'd-1')
  await adminCancelOrder(client, { orderId: 'o', reason: 'المحل مبيردش', fromStatus: 'pending', fromDriverId: null })
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/assign_order', { p_order_id: 'o', p_driver_id: 'd-2', p_from_driver_id: 'd-1' }],
    ['rpc/assign_order', { p_order_id: 'o', p_driver_id: 'd-2' }],
    ['rpc/release_order', { p_order_id: 'o', p_from_driver_id: 'd-1' }],
    ['rpc/admin_cancel_order', { p_order_id: 'o', p_reason: 'المحل مبيردش', p_from_status: 'pending' }],
  ])
})

it('hears of every order, and stops', () => {
  const on = vi.fn()
  const channel = { on: (...args: unknown[]) => (on(...args), channel), subscribe: (said: (status: string) => void) => (said('SUBSCRIBED'), channel) }
  const removeChannel = vi.fn()
  const client = { channel: vi.fn(() => channel), removeChannel } as unknown as LaffaClient
  const onChange = vi.fn()
  const stop = watchAllOrders(client, onChange)
  expect(on).toHaveBeenCalledWith('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
  // For what came before the connection was there.
  expect(onChange).toHaveBeenCalledTimes(1)
  stop()
  expect(removeChannel).toHaveBeenCalledWith(channel)
})
