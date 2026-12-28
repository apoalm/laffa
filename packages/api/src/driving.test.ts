import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import type { LaffaClient } from './client'
import {
  claimOrder, driverDoneOrdersQuery, driverOffersQuery, driverOrderQuery, driverOrdersQuery, drivingQuery, markDelivered, markFailed, markPickedUp,
  setAvailable, watchDriving,
} from './driving'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>
const step = (id: number, to_status: string, actor_id: string | null = 'user-1') => ({ id, to_status, actor_id })
const row = (more: object = {}) => ({
  id: ID, number: 1042, status: 'driver_assigned', store_name: 'مشويات', store_name_en: null, zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  items_total_cents: 25_200, delivery_fee_cents: 1500, is_returnable: false, returned_at: null, failure: null, accepted_at: '2026-12-24T10:00:00Z',
  prep_minutes: 20, delivered_at: null, created_at: '2026-12-24T09:58:00Z', payment: { cash_due_cents: 26_700 },
  history: [step(1, 'pending', 'c'), step(2, 'accepted', 'm'), step(3, 'driver_assigned')], entries: [], ...more,
})
const contact = { phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: '3', latitude: 27.44, longitude: 30.81 }
const full = (more: object = {}) => row({
  store_phone: '0880000001', store_address: 'شارع الجيش', customer_name: 'منى أحمد', note: 'رنّ عليا', has_prescription: false, contact, complaints: [],
  items: [
    { id: 2, name: 'سلطة', pieces: 1, grams: null, options: [], line_total_cents: 1500, position: 2 },
    { id: 1, name: 'كفتة', pieces: 2, grams: null, options: [{ group: 'الحجم', name: 'كبير' }], line_total_cents: 23_700, position: 1 },
  ],
  ...more,
})

describe('the state of a driver', () => {
  it('reads the state and the numbers behind it', async () => {
    const { client, calls } = createStubClient({
      body: {
        state: 'full', open_orders: 2, max_open_orders: 2, fee_cents: 300, free_until: '2027-02-24T21:59:59+00:00',
        center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
      },
    })
    await expect(read(drivingQuery(client))).resolves.toEqual({
      state: 'full', openOrders: 2, maxOpenOrders: 2, feeCents: 300, freeUntil: '2027-02-24T21:59:59+00:00',
      center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' },
    })
    expect(calls[0]?.path).toBe('rpc/my_driving')
  })

  it('starts and stops', async () => {
    const { client, calls } = createStubClient({ body: { profile_id: 'user-1' } })
    await setAvailable(client, 'user-1', true)
    expect(calls[0]).toMatchObject({ method: 'PATCH', path: 'drivers', query: { profile_id: 'eq.user-1' }, body: { is_available: true } })
  })

  it('does not say that it started if nothing was written', async () => {
    const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    await expect(setAvailable(client, 'user-1', true)).rejects.toMatchObject({ code: 'not_allowed' })
  })
})

describe('offers', () => {
  it('reads what may be taken, the oldest first', async () => {
    const { client, calls } = createStubClient({
      body: [{
        order_id: ID, store_name: 'مشويات', store_name_en: 'Grills', store_zone_ar: 'المحطة', store_zone_en: 'El Mahatta', zone_ar: 'الحمراء', zone_en: 'El Hamra',
        pay_store_cents: 25_200, collect_cents: 26_700, earn_cents: 1500, ready_at: '2026-12-24T10:20:00Z',
      }],
    })
    await expect(read(driverOffersQuery(client))).resolves.toEqual([{
      orderId: ID, storeName: 'مشويات', storeNameEn: 'Grills', storeZone: { nameAr: 'المحطة', nameEn: 'El Mahatta' }, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
      payCents: 25_200, collectCents: 26_700, earnCents: 1500, laffaCents: 0, readyAt: '2026-12-24T10:20:00Z',
    }])
    expect(calls[0]).toMatchObject({ path: 'order_offers', query: { order: 'created_at.asc,order_id.asc' } })
  })
})

describe('the orders of a driver', () => {
  it('reads what is with the driver, also what has to go back', async () => {
    const { client, calls } = createStubClient({ body: [row()] })
    await expect(read(driverOrdersQuery(client, 'user-1'))).resolves.toEqual([{
      id: ID, number: 1042, status: 'driver_assigned', storeName: 'مشويات', storeNameEn: null, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
      payCents: 25_200, collectCents: 26_700, earnCents: 1500, laffaCents: 0, isReturnable: false, returnedAt: null, failure: null, readyAt: '2026-12-24T10:20:00.000Z',
      deliveredAt: null, createdAt: '2026-12-24T09:58:00Z', isAssignedByLaffa: false, isRepaidByLaffa: false,
    }])
    expect(calls[0]?.query).toMatchObject({
      driver_id: 'eq.user-1', or: '(status.in.(driver_assigned,picked_up),and(status.eq.failed,is_returnable.is.true,returned_at.is.null))',
    })
  })

  it('knows when an admin gave it to them', async () => {
    const answer = async (history: object[]) => {
      const [order] = await read<{ isAssignedByLaffa: boolean }[]>(driverOrdersQuery(createStubClient({ body: [row({ history })] }).client, 'user-1'))
      return order?.isAssignedByLaffa
    }
    await expect(answer([step(1, 'pending'), step(3, 'driver_assigned', 'admin')])).resolves.toBe(true)
    // They had it, an admin took it back, and they took it again. The rows come in any order.
    await expect(answer([step(9, 'driver_assigned'), step(3, 'driver_assigned', 'admin'), step(5, 'accepted', 'admin')])).resolves.toBe(false)
  })

  it('asks again by itself, also while nobody looks', () => {
    const { client } = createStubClient()
    for (const query of [drivingQuery(client), driverOffersQuery(client), driverOrdersQuery(client, 'user-1')]) {
      expect(query).toMatchObject({ refetchInterval: 15_000, refetchIntervalInBackground: true })
    }
  })

  it('reads what is over, page by page', async () => {
    const { client, calls } = createStubClient({ body: [row({ status: 'delivered' })] })
    const query = driverDoneOrdersQuery(client, 'user-1')
    const { pages } = await new QueryClient().fetchInfiniteQuery(query)
    expect(pages[0]).toHaveLength(1)
    expect(calls[0]?.query).toMatchObject({
      driver_id: 'eq.user-1', order: 'created_at.desc',
      or: '(status.in.(delivered,cancelled),and(status.eq.failed,or(is_returnable.is.false,returned_at.not.is.null)))',
    })
    const page = (length: number) => Array.from({ length }, (_, index) => ({ createdAt: `t${index}` })) as never[]
    expect(query.getNextPageParam(page(30), [], null, [])).toBe('t29')
    expect(query.getNextPageParam(page(29), [], null, [])).toBeNull()
  })

  it('reads one order with everything that the way needs', async () => {
    const { client } = createStubClient({ body: [full()] })
    await expect(read(driverOrderQuery(client, ID, 'user-1'))).resolves.toMatchObject({
      number: 1042, store: { phone: '0880000001', address: 'شارع الجيش' }, customerName: 'منى أحمد', note: 'رنّ عليا',
      contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: '3', location: { latitude: 27.44, longitude: 30.81 } },
      items: [{ id: 1, name: 'كفتة', options: [{ group: 'الحجم', name: 'كبير' }] }, { id: 2 }],
    })
  })

  it('knows only that an order has a prescription, and does not even ask for the photo or the note', async () => {
    const { client, calls } = createStubClient({ body: [full({ has_prescription: true, note: null, items: [] })] })
    await expect(read(driverOrderQuery(client, ID, 'user-1'))).resolves.toMatchObject({ hasPrescription: true, note: null, items: [] })
    expect(calls[0]?.query.select).not.toMatch(/prescription_path|order_private_notes/)
  })

  it('has no contact after the delivery, and no place without both numbers', async () => {
    const { client } = createStubClient({ body: [full({ status: 'delivered', contact: null })] })
    await expect(read(driverOrderQuery(client, ID, 'user-1'))).resolves.toMatchObject({ contact: null })
    const half = createStubClient({ body: [full({ contact: { ...contact, longitude: null } })] })
    await expect(read(driverOrderQuery(half.client, ID, 'user-1'))).resolves.toMatchObject({ contact: { location: null } })
  })

  it('knows that Laffa repaid it in the place of the store, and what the driver reported', async () => {
    const report = (id: string, status: string, resolution: string | null, created_at: string) => ({ id, description: 'مش راضي', status, resolution, created_at })
    const { client } = createStubClient({
      body: [full({
        status: 'failed', is_returnable: true, returned_at: '2026-12-24T13:00:00Z', contact: null, entries: [{ type: 'order_fee' }, { type: 'failed_order_compensation' }],
        complaints: [report('a', 'rejected', 'لأ', '2026-12-24T11:00:00Z'), report('b', 'resolved', 'رجعنالك', '2026-12-24T12:00:00Z')],
      })],
    })
    await expect(read(driverOrderQuery(client, ID, 'user-1'))).resolves.toMatchObject({
      isRepaidByLaffa: true,
      reports: [{ id: 'b', description: 'مش راضي', status: 'resolved', answer: 'رجعنالك' }, { id: 'a', status: 'rejected', answer: 'لأ' }],
    })
  })

  it('looks for the answer to a report now and then', () => {
    const { refetchInterval } = driverOrderQuery(createStubClient().client, ID, 'user-1')
    const every = (reports: object[] | undefined) => (refetchInterval as (query: object) => unknown)({ state: { data: reports && { reports } } })
    expect([every([{ status: 'resolved' }, { status: 'open' }]), every([{ status: 'rejected' }]), every([]), every(undefined)]).toEqual([30_000, false, false, false])
  })

  it('says that an order is not with them, also for a link that was cut short', async () => {
    const { client, calls } = createStubClient({ body: [] })
    await expect(read(driverOrderQuery(client, ID, 'user-1'))).rejects.toMatchObject({ code: 'order_not_found' })
    expect(calls[0]?.query).toMatchObject({ id: `eq.${ID}`, driver_id: 'eq.user-1' })
    await expect(read(driverOrderQuery(client, 'abc', 'user-1'))).rejects.toMatchObject({ code: 'order_not_found' })
    expect(calls).toHaveLength(1)
  })
})

it('takes and closes an order through the database', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await claimOrder(client, 'o')
  await markPickedUp(client, 'o')
  await markDelivered(client, 'o')
  await markFailed(client, 'o', 'absent')
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/claim_order', { p_order_id: 'o' }],
    ['rpc/mark_picked_up', { p_order_id: 'o' }],
    ['rpc/mark_delivered', { p_order_id: 'o' }],
    ['rpc/mark_failed', { p_order_id: 'o', p_failure: 'absent' }],
  ])
  const late = createStubClient({ status: 400, body: { code: 'P0001', message: 'order_taken' } })
  await expect(claimOrder(late.client, 'o')).rejects.toMatchObject({ code: 'order_taken' })
})

it('calls back for offers of the center and orders of the driver, and for what came in the meantime', () => {
  const listeners: (() => void)[] = []
  let status: (next: string) => void = () => {}
  const channel = {
    on: vi.fn((_event: string, _filter: object, listener: () => void) => (listeners.push(listener), channel)),
    subscribe: vi.fn((listener: typeof status) => ((status = listener), channel)),
  }
  const client = { channel: vi.fn<(name: string) => typeof channel>(() => channel), removeChannel: vi.fn(async () => 'ok') }
  const onChange = vi.fn()
  const stop = watchDriving(client as unknown as LaffaClient, { userId: 'user-1', centerId: 7 }, onChange)
  // Realtime cannot filter a deletion: it has the key of the row and nothing else.
  expect(channel.on.mock.calls.map(([, filter]) => filter)).toEqual([
    { event: 'INSERT', schema: 'public', table: 'order_offers', filter: 'center_id=eq.7' },
    { event: 'DELETE', schema: 'public', table: 'order_offers' },
    { event: '*', schema: 'public', table: 'orders', filter: 'driver_id=eq.user-1' },
  ])
  status('SUBSCRIBED')
  for (const change of listeners) change()
  status('CHANNEL_ERROR')
  expect(onChange).toHaveBeenCalledTimes(4)
  stop()
  expect(client.removeChannel).toHaveBeenCalledWith(channel)
  watchDriving(client as unknown as LaffaClient, { userId: 'user-1', centerId: 7 }, onChange)
  const [first, second] = client.channel.mock.calls.map(([name]) => name)
  expect(first).not.toBe(second)
})
