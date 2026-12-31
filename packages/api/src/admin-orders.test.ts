import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import {
  type AdminOrder, adminCancelOrder, adminDoneOrdersQuery, adminOpenOrdersQuery, adminOrderByNumberQuery, adminOrderQuery, assignOrder, centerDriversQuery, releaseOrder,
  watchAllOrders,
} from './admin-orders'
import type { LaffaClient } from './client'
import type { AdminPrescription } from './prescriptions'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>

const row = (more: object = {}) => ({
  id: ID, number: 1042, status: 'accepted', store_name: 'مشويات', store_name_en: 'Grills', customer_name: 'منى أحمد', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  created_at: '2026-12-24T10:00:00Z', center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, offer: { created_at: '2026-12-24T10:02:00Z' }, store: { merchant: { status: 'active' } }, ...more,
})
const SUMMARY = {
  kind: 'order', id: ID, number: 1042, status: 'accepted', storeName: 'مشويات', storeNameEn: 'Grills', customerName: 'منى أحمد', zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
  center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' }, createdAt: '2026-12-24T10:00:00Z', offeredAt: '2026-12-24T10:02:00Z', isDriverSuspended: false, isStoreSuspended: false,
}
const step = (id: number, from_status: string | null, to_status: string, more: object = {}) => ({
  id, from_status, to_status, driver_id: null, actor_id: 'someone', reason: null, created_at: `2026-12-24T10:0${id}:00Z`, driver: null, ...more,
})
const full = (more: object = {}) => row({
  customer_id: 'c-1', driver_id: null, store_phone: '0880000001', store_address: 'شارع الجيش', driver_name: null, driver_phone: null, note: 'رنّ عليا', failure: null,
  is_returnable: false, cancel_reason: null, prep_minutes: 20, items_total_cents: 25_200, delivery_fee_cents: 1500, payment: { cash_due_cents: 26_700 },
  contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3' },
  items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [], line_total_cents: 25_200, position: 1 }],
  history: [step(2, 'pending', 'accepted', { actor_id: 'm-1' }), step(1, null, 'pending', { actor_id: 'c-1' })], prescription: null, store_review: null, driver_review: null, complaints: [],
  ...more,
})
/** Answers the order, and how many the customer did not take before. */
const stubOrder = (order: object | null, failed = 0) =>
  createStubClient(({ method, path }) => method === 'HEAD' ? { headers: { 'content-range': `*/${failed}` } } : { body: order && path === 'orders' ? [order] : [] })
/** Answers orders and prescriptions, each from their own table. */
const stubBoth = (orders: object[], prescriptions: object[]) => createStubClient(({ path }) => ({ body: path === 'orders' ? orders : path === 'service_requests' ? [] : prescriptions }))

const rx = (more: object = {}) => ({
  id: ID, number: 1050, status: 'pending', store_name: 'صيدلية منى', store_name_en: null, customer_name: 'منى أحمد', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  created_at: '2026-12-24T10:01:00Z', zone: { center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' } }, waiting_since: '2026-12-24T10:01:00Z', first_reply_at: null, last_message_at: '2026-12-24T10:01:00Z', quoted_at: null, ...more,
})
const RX = {
  kind: 'prescription', id: ID, number: 1050, status: 'pending', storeName: 'صيدلية منى', storeNameEn: null, customerName: 'منى أحمد', zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
  center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' }, createdAt: '2026-12-24T10:01:00Z', waitingSince: '2026-12-24T10:01:00Z', quotedAt: null,
  firstReplyAt: null, lastMessageAt: '2026-12-24T10:01:00Z',
}
const fullRx = (more: object = {}) => rx({
  customer_id: 'c-1', customer_note: 'علبة واحدة', pharmacist_note: null, status_reason: null, quoted_at: null, expires_at: null, closed_at: null, prep_minutes: null,
  store: { phone: '0880000002', address: 'شارع الجيش' }, customer: { phone: '+201000000001' },
  images: [{ image_path: 'prescription/2.webp', position: 2 }, { image_path: 'prescription/1.webp', position: 1 }], items: [], closes_at: null, past: [], ...more,
})
const QUOTED = {
  status: 'quoted', first_reply_at: '2026-12-24T10:20:00Z', quoted_at: '2026-12-24T10:20:00Z', expires_at: '2026-12-24T12:20:00Z', prep_minutes: 25,
  items: [{ id: 2, name: 'Brufen', pieces: 1, unit_price_cents: null, position: 2 }, { id: 1, name: 'Panadol', pieces: 2, unit_price_cents: 4800, position: 1 }],
}

describe('the orders of every store', () => {
  it('reads what is not over, the oldest first, with the time when drivers were offered it', async () => {
    const { client, calls } = stubBoth([row(), row({ id: 'late', status: 'pending', offer: null, created_at: '2026-12-24T10:02:00Z' })], [rx({ id: 'rx' })])
    await expect(read(adminOpenOrdersQuery(client))).resolves.toEqual([SUMMARY, { ...RX, id: 'rx' }, { ...SUMMARY, id: 'late', status: 'pending', offeredAt: null, createdAt: '2026-12-24T10:02:00Z' }])
    expect(calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ status: 'in.(pending,quoted)', order: 'created_at.asc,id.asc' })
    expect(calls.find(({ path }) => path === 'orders')).toMatchObject({
      path: 'orders', query: { status: 'in.(pending,accepted,driver_assigned,picked_up)', order: 'created_at.asc,id.asc' },
    })
  })

  it.each([['suspended', true], ['active', false]])('says whether the driver of an order can still see it: %s', async (status, isDriverSuspended) => {
    const { client, calls } = stubBoth([row({ status: 'picked_up', offer: null, driver: { status } })], [])
    await expect(read(adminOpenOrdersQuery(client))).resolves.toMatchObject([{ status: 'picked_up', isDriverSuspended }])
    // An order has two people in the same table: its customer and its driver.
    expect(calls.find(({ path }) => path === 'orders')?.query.select).toContain('driver:profiles!orders_driver_id_fkey(status)')
    await expect(read(adminOrderQuery(stubOrder(full({ status: 'picked_up', driver_id: 'd-1', driver_name: 'محمود', driver_phone: null, driver: { status } })).client, ID))).resolves.toMatchObject({
      isDriverSuspended, driver: { id: 'd-1', name: 'محمود' },
    })
  })

  it('says when the store of an order cannot see it any more', async () => {
    const suspended = { store: { merchant: { status: 'suspended' } } }
    const { client, calls } = stubBoth([row(suspended)], [])
    await expect(read(adminOpenOrdersQuery(client))).resolves.toEqual([{ ...SUMMARY, isStoreSuspended: true }])
    expect(calls.find(({ path }) => path === 'orders')?.query.select).toContain('store:stores!orders_store_id_fkey(merchant:profiles!stores_merchant_id_fkey(status))')
    await expect(read(adminOrderQuery(stubOrder(full(suspended)).client, ID))).resolves.toMatchObject({ isStoreSuspended: true, store: { phone: '0880000001', address: 'شارع الجيش' } })
  })

  it('has one row for a prescription that became an order between the two answers', async () => {
    const both = () => stubBoth([row({ number: 1050 })], [rx({ status: 'quoted' })]).client
    for (const query of [adminOpenOrdersQuery(both()), adminOrderByNumberQuery(both(), 1050)]) {
      const found = await read<{ kind: string }[]>(query)
      expect(found.map(({ kind }) => kind)).toEqual(['order'])
    }
  })

  it('asks about an open order again, and not about one that is over', () => {
    const every = (status: string, kind = 'order') => {
      const { refetchInterval } = adminOrderQuery(createStubClient().client, ID)
      return typeof refetchInterval === 'function' && refetchInterval({ state: { data: { kind, status } } } as never)
    }
    expect(['pending', 'accepted', 'driver_assigned', 'picked_up'].map((status) => every(status))).toEqual([15_000, 15_000, 15_000, 15_000])
    expect(['delivered', 'rejected', 'cancelled', 'failed'].map((status) => every(status))).toEqual([false, false, false, false])
    expect(['pending', 'quoted', 'declined', 'rejected', 'cancelled', 'expired'].map((status) => every(status, 'prescription'))).toEqual([15_000, 15_000, false, false, false, false])
  })

  it('asks again by itself', () => {
    expect(adminOpenOrdersQuery(createStubClient().client)).toMatchObject({ refetchInterval: 15_000 })
  })

  it('reads what is over, page by page', async () => {
    const { client, calls } = stubBoth([row({ status: 'delivered', offer: null })], [rx({ id: 'rx', status: 'expired' })])
    const query = adminDoneOrdersQuery(client)
    const { pages } = await new QueryClient().fetchInfiniteQuery(query)
    expect(pages[0]?.map(({ kind, status }) => [kind, status])).toEqual([['prescription', 'expired'], ['order', 'delivered']])
    // An accepted one is an order.
    expect(calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ status: 'in.(declined,rejected,cancelled,expired)', order: 'created_at.desc', limit: '30' })
    expect(calls.find(({ path }) => path === 'orders')?.query).toMatchObject({ status: 'in.(rejected,cancelled,delivered,failed)', order: 'created_at.desc', limit: '30' })
    const page = (length: number) => Array.from({ length }, (_, index) => ({ createdAt: `t${index}` })) as never[]
    expect(query.getNextPageParam(page(30), [], null, [])).toBe('t29')
    expect(query.getNextPageParam(page(29), [], null, [])).toBeNull()
  })

  it('leaves for the next page what does not fit, and loses nothing', async () => {
    const at = (minute: number) => new Date(Date.parse('2026-12-24T00:00:00Z') + minute * 60_000).toISOString()
    const { client, calls } = stubBoth(
      Array.from({ length: 30 }, (_, index) => row({ id: `o${index}`, status: 'delivered', offer: null, created_at: at(100 - index * 2) })),
      Array.from({ length: 30 }, (_, index) => rx({ id: `rx${index}`, status: 'expired', created_at: at(99 - index * 2) })),
    )
    const { pages } = await new QueryClient().fetchInfiniteQuery({ ...adminDoneOrdersQuery(client), pages: 2 })
    expect(pages[0]).toHaveLength(30)
    expect(pages[0]?.at(-1)?.createdAt).toBe(at(71))
    // One read of each table for a page.
    expect(calls.slice(3).map(({ query }) => query.created_at)).toEqual([`lt.${at(71)}`, `lt.${at(71)}`, `lt.${at(71)}`])
  })

  it('finds one by its number, whatever became of it', async () => {
    const { client, calls } = stubBoth([row()], [])
    await expect(read(adminOrderByNumberQuery(client, 1042))).resolves.toEqual([SUMMARY])
    expect(calls.find(({ path }) => path === 'orders')?.query).toMatchObject({ number: 'eq.1042' })
    expect(calls.find(({ path }) => path === 'orders')?.query.status).toBeUndefined()
    const prescriptions = stubBoth([], [rx({ status: 'rejected' })])
    await expect(read(adminOrderByNumberQuery(prescriptions.client, 1050))).resolves.toEqual([{ ...RX, status: 'rejected' }])
    // Its order has the same number.
    expect(prescriptions.calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ number: 'eq.1050', status: 'neq.accepted' })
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

  it('tells what happened before a quote became an order, in the place of what an order begins with', async () => {
    const prescription = {
      customer_note: 'علبة', created_at: '2026-12-24T10:00:00Z', first_reply_at: '2026-12-24T10:05:00Z',
      past: [{ quoted_at: '2026-12-24T10:10:00Z', items: [{ name: 'a', pieces: 2, price_cents: 15_000 }, { name: 'b', pieces: 1, price_cents: null }], prep_minutes: 15 }], quoted_at: '2026-12-24T10:20:00Z', closed_at: '2026-12-24T10:31:00Z', images: [{ image_path: 'prescription/1.webp', position: 0 }] }
    const history = [step(1, null, 'pending', { actor_id: 'c-1' }), step(2, 'pending', 'accepted', { actor_id: 'c-1' }), step(3, 'accepted', 'driver_assigned', { driver_id: 'd-1', actor_id: 'd-1' })]
    const order = await read<AdminOrder>(adminOrderQuery(stubOrder(full({ note: null, prescription, history })).client, ID))
    expect(order).toMatchObject({ isFromPrescription: true, note: 'علبة', prescriptionPaths: ['prescription/1.webp'] })
    expect(order.prescriptionEvents).toEqual([
      { kind: 'sent', at: '2026-12-24T10:00:00Z', cents: null, prepMinutes: null, reason: null },
      { kind: 'firstReply', at: '2026-12-24T10:05:00Z', cents: null, prepMinutes: null, reason: null },
      { kind: 'quoted', at: '2026-12-24T10:10:00Z', cents: 30_000, prepMinutes: 15, reason: null },
      { kind: 'quotedAgain', at: '2026-12-24T10:20:00Z', cents: 25_200, prepMinutes: 20, reason: null },
      { kind: 'accepted', at: '2026-12-24T10:31:00Z', cents: null, prepMinutes: null, reason: null },
    ])
    expect(order.events.map(({ kind }) => kind)).toEqual(['claimed'])
    // Any other order begins as it always did.
    const other = await read<AdminOrder>(adminOrderQuery(stubOrder(full()).client, ID))
    expect([other.prescriptionEvents, other.events.map(({ kind }) => kind)]).toEqual([[], ['pending', 'accepted']])
  })

  it('says how the customer liked it, and of what they complained', async () => {
    const complaints = [{ id: 'old', created_at: '2026-12-24T11:00:00Z' }, { id: 'new', created_at: '2026-12-24T12:00:00Z' }]
    await expect(read(adminOrderQuery(stubOrder(full({ store_review: { stars: 5 }, driver_review: { stars: 4 }, complaints })).client, ID))).resolves.toMatchObject({
      isFromPrescription: false, ratings: { store: 5, driver: 4 }, complaintId: 'new',
    })
    await expect(read(adminOrderQuery(stubOrder(full()).client, ID))).resolves.toMatchObject({ ratings: { store: null, driver: null }, complaintId: null })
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

describe('one prescription', () => {
  const readRx = (more: object = {}) => read<AdminPrescription>(adminOrderQuery(stubBoth([], [fullRx(more)]).client, ID))
  const happened = async (more: object) => (await readRx(more)).events.map(({ kind, at, cents, prepMinutes, reason }) => [kind, at.slice(11, 16), cents, prepMinutes, reason])

  it('has both sides with their phone, and the photos in their order', async () => {
    await expect(readRx()).resolves.toMatchObject({
      ...RX, customerId: 'c-1', store: { phone: '0880000002', address: 'شارع الجيش' }, customerPhone: '+201000000001', note: 'علبة واحدة',
      photos: ['prescription/1.webp', 'prescription/2.webp'], items: [],
    })
  })

  it('tells what happened, and what the quote came to', async () => {
    const sent = ['sent', '10:01', null, null, null]
    expect(await happened({ first_reply_at: '2026-12-24T10:03:00Z', status: 'expired', closed_at: '2026-12-24T12:03:00Z' })).toEqual([
      sent, ['firstReply', '10:03', null, null, null], ['abandoned', '12:03', null, null, null],
    ])
    // A no may be the first answer.
    expect((await happened({ first_reply_at: '2026-12-24T10:05:00Z', status: 'rejected', status_reason: 'x', closed_at: '2026-12-24T10:05:00Z' })).map(([kind]) => kind)).toEqual(['sent', 'rejected'])
    const quoted = ['quoted', '10:20', 9600, 25, null]
    expect(await happened({})).toEqual([sent])
    expect(await happened(QUOTED)).toEqual([sent, quoted])
    expect(await happened({ ...QUOTED, status: 'declined', closed_at: '2026-12-24T10:31:00Z' })).toEqual([sent, quoted, ['declined', '10:31', null, null, null]])
    expect(await happened({ ...QUOTED, status: 'expired', closed_at: '2026-12-24T12:20:00Z' })).toEqual([sent, quoted, ['expired', '12:20', null, null, null]])
    expect(await happened({ status: 'cancelled', closed_at: '2026-12-24T10:05:00Z' })).toEqual([sent, ['cancelled', '10:05', null, null, null]])
    expect(await happened({ status: 'rejected', status_reason: 'الصورة مش واضحة', closed_at: '2026-12-24T10:05:00Z' })).toEqual([sent, ['rejected', '10:05', null, null, 'الصورة مش واضحة']])
  })

  it('is read as its order once the customer accepted, also between two answers', async () => {
    let reads = 0
    const { client } = createStubClient(({ method, path }) => {
      if (method === 'HEAD') return { headers: { 'content-range': '*/0' } }
      if (path === 'prescription_requests') return { body: [fullRx({ ...QUOTED, status: 'accepted' })] }
      if (path !== 'orders') return { body: [] }
      return { body: (reads += 1) === 1 ? [] : [full()] }
    })
    await expect(read(adminOrderQuery(client, ID))).resolves.toMatchObject({ kind: 'order', number: 1042 })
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

it('hears of every order and prescription, and stops', () => {
  const on = vi.fn()
  const channel = { on: (...args: unknown[]) => (on(...args), channel), subscribe: (said: (status: string) => void) => (said('SUBSCRIBED'), channel) }
  const removeChannel = vi.fn()
  const client = { channel: vi.fn(() => channel), removeChannel } as unknown as LaffaClient
  const onChange = vi.fn()
  const stop = watchAllOrders(client, onChange)
  expect(on).toHaveBeenCalledWith('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
  expect(on).toHaveBeenCalledWith('postgres_changes', { event: '*', schema: 'public', table: 'prescription_requests' }, expect.any(Function))
  // For what came before the connection was there.
  expect(onChange).toHaveBeenCalledTimes(1)
  stop()
  expect(removeChannel).toHaveBeenCalledWith(channel)
})
