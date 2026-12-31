import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import type { LaffaClient } from './client'
import { cancelOrder, myOrderQuery, myOrdersQuery, myPastOrdersQuery, sentOrderQuery, watchMyOrders } from './my-orders'
import { createStubClient } from './stub-client'

const row = {
  number: 1042, store_name: 'مشويات', store_name_en: 'Grills', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  contact: { address_label: 'Home' }, payment: { cash_due_cents: 20_600 },
}

it('reads what a customer sees right after the order', async () => {
  const { client, calls } = createStubClient({ body: [row] })
  await expect(new QueryClient().fetchQuery(sentOrderQuery(client, 'order-1'))).resolves.toEqual({
    number: 1042, storeName: 'مشويات', storeNameEn: 'Grills', zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' }, addressLabel: 'Home', cashCents: 20_600,
  })
  expect(calls[0]).toMatchObject({ path: 'orders', query: { id: 'eq.order-1' } })
})

it('says that there is no such order', async () => {
  const { client } = createStubClient({ body: [] })
  await expect(new QueryClient().fetchQuery(sentOrderQuery(client, 'order-1'))).rejects.toMatchObject({ code: 'order_not_found' })
})

const ID = '00000000-0000-4000-a000-000000000001'
const item = (more: object = {}) => ({
  id: 1, product_id: 'kofta', name: 'كفتة', name_en: 'Kofta', sale_unit: 'piece', pieces: 2, grams: null, unit_original_cents: 12_000,
  unit_price_cents: 9600, options: [], line_total_cents: 19_200, position: 1, ...more,
})
const summary = (more: object = {}) => ({
  id: ID, request_id: 'r1', number: 1042, status: 'accepted', store_id: 's1', store_name: 'مشويات', store_name_en: null, center_id: 7, created_at: '2026-12-24T12:14:00Z',
  store: { logo_path: 'logos/1.webp', section: { color: 'yellow', icon: 'utensils' } }, payment: { cash_due_cents: 13_700, coupon_id: 1, coupon_discount_cents: 4000, wallet_cents: 3000 }, items: [item()], ...more,
})
/** Somebody without a prescription. */
const ordersOnly = (rows: unknown[]) => createStubClient(({ path }) => ({ body: path === 'orders' ? rows : [] }))
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

describe('the list', () => {
  it('reads what is on its way', async () => {
    const { client, calls } = ordersOnly([
      summary({ items: [item({ position: 2 }), item({ id: 2, position: 1, name: 'طماطم', pieces: null, grams: 750, options: [{ id: 'o1', group: 'g', name: 'كبير', name_en: 'Large' }, { name: 'قديم' }] })] }),
    ])
    await expect(read(myOrdersQuery(client, 'user-1'))).resolves.toMatchObject([
      {
        id: ID, requestId: 'r1', number: 1042, status: 'accepted', storeId: 's1', centerId: 7, store: { logoPath: 'logos/1.webp', section: { color: 'yellow' } }, payment: { cashCents: 13_700, couponCents: 4000, walletCents: 3000, hasCoupon: true },
        items: [
          // An order from before the ids of its choices were kept.
          { name: 'طماطم', pieces: null, grams: 750, options: [{ id: 'o1', name: 'كبير', nameEn: 'Large' }, { id: null, name: 'قديم', nameEn: null }] },
          { productId: 'kofta', pieces: 2, unitCents: 9600, beforeCents: 12_000, totalCents: 19_200 },
        ],
      },
    ])
    expect(calls[0]).toMatchObject({ path: 'orders', query: { customer_id: 'eq.user-1', status: 'in.(pending,accepted,driver_assigned,picked_up)' } })
  })

  it('asks again only while something is on its way', () => {
    const { client } = createStubClient()
    const interval = myOrdersQuery(client, 'user-1').refetchInterval as unknown as (query: unknown) => unknown
    expect([[], [{}], undefined].map((data) => interval({ state: { data } }))).toEqual([false, 30_000, false])
  })

  it('has the requests for a craftsman among them, the newest first', async () => {
    const service = (id: string, created_at: string) => ({ id, number: 7, status: 'pending', timing: 'now', scheduled_on: null, scheduled_period: null, quote_cents: null, created_at, trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'أ', zone_name_en: 'A', trade: null })
    const { client } = createStubClient(({ path }) => ({ body: path === 'orders' ? [summary()] : path === 'service_requests' ? [service('new', '2026-12-24T12:20:00Z'), service('old', '2026-12-24T12:00:00Z')] : [] }))
    const ids = [['service', 'new'], ['order', ID], ['service', 'old']]
    await expect(read(myOrdersQuery(client, 'user-1'))).resolves.toMatchObject(ids.map(([kind, id]) => ({ kind, id })))
    const past = await new QueryClient().fetchInfiniteQuery(myPastOrdersQuery(client, 'user-1'))
    expect(past.pages[0]).toMatchObject(ids.map(([kind, id]) => ({ kind, id })))
  })

  it('loses nothing of the three lists between two pages', async () => {
    const at = (hour: number) => `2026-12-24T${String(hour).padStart(2, '0')}:00:00Z`
    // 23 hours of orders, and a request for a craftsman after every second one of them.
    const orders = Array.from({ length: 23 }, (_, index) => summary({ id: `o${index}`, status: 'delivered', created_at: at(index) })).toReversed()
    const services = Array.from({ length: 11 }, (_, index) => ({ id: `s${index}`, number: 7, status: 'completed', timing: 'now', scheduled_on: null, scheduled_period: null, quote_cents: 1, created_at: at(index * 2).replace(':00:00Z', ':30:00Z'), trade_name_ar: 'أ', trade_name_en: 'A', zone_name_ar: 'أ', zone_name_en: 'A', trade: null })).toReversed()
    const { client } = createStubClient(({ path, query }) => {
      const rows: { created_at: string }[] = path === 'orders' ? orders : path === 'service_requests' ? services : []
      return { body: rows.filter(({ created_at }) => !query.created_at || created_at < query.created_at.replace('lt.', '')).slice(0, 20) }
    })
    const { pages } = await new QueryClient().fetchInfiniteQuery({ ...myPastOrdersQuery(client, 'user-1'), pages: 3 })
    const ids = pages.flat().map(({ id }) => id)
    expect(pages.map((page) => page.length)).toEqual([20, 14])
    expect(new Set(ids).size).toBe(34)
    expect(pages.flat().map(({ createdAt }) => createdAt)).toEqual(pages.flat().map(({ createdAt }) => createdAt).toSorted().toReversed())
  })

  it('has no logo of a store that customers may not see', async () => {
    const { client } = ordersOnly([summary({ store: null })])
    await expect(read(myOrdersQuery(client, 'user-1'))).resolves.toMatchObject([{ store: null, storeName: 'مشويات' }])
  })

  it('reads the old ones in pages', async () => {
    const page = Array.from({ length: 20 }, (_, index) => summary({ id: `o${index}`, created_at: `2026-12-${String(24 - index).padStart(2, '0')}T12:00:00Z` }))
    const { client, calls } = createStubClient(({ path, query }) => ({ body: path !== 'orders' ? [] : query.created_at ? [summary({ id: 'last' })] : page }))
    const queryClient = new QueryClient()
    const result = await queryClient.fetchInfiniteQuery({ ...myPastOrdersQuery(client, 'user-1'), pages: 3 })
    expect(result.pages.map((one) => one.length)).toEqual([20, 1])
    const asked = calls.filter(({ path }) => path === 'orders')
    expect(asked).toHaveLength(2)
    expect(asked[1]?.query).toMatchObject({ created_at: 'lt.2026-12-05T12:00:00Z', status: 'in.(delivered,rejected,cancelled,failed)', limit: '20' })
  })
})

describe('one order', () => {
  const full = (more: object = {}) => ({
    ...summary(), customer_id: 'user-1', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', items_original_cents: 24_000, items_discount_cents: 4800,
    offer_discount_cents: 0, delivery_fee_cents: 1500, delivery_minutes: 10, prep_minutes: 20, accepted_at: '2026-12-24T12:16:00Z', driver_name: null,
    driver_phone: null, note: 'من غير شطة', status_reason: null, failure: null,
    contact: { address_label: 'البيت', street: 'شارع الجيش', landmark: null, floor: null },
    history: [
      { id: 2, to_status: 'accepted', created_at: '2026-12-24T12:16:00Z', actor_id: 'merchant' },
      { id: 1, to_status: 'pending', created_at: '2026-12-24T12:14:00Z', actor_id: 'user-1' },
    ],
    complaints: [
      { id: 'c1', kind: 'delay', description: 'اتأخر', status: 'resolved', resolution: 'آسفين', created_at: '2026-12-24T13:00:00Z' },
      { id: 'c2', kind: 'quality', description: 'بارد', status: 'open', resolution: null, created_at: '2026-12-24T14:00:00Z' },
    ],
    ...more,
  })

  it('reads all of it', async () => {
    const { client, calls } = createStubClient({ body: [full()] })
    await expect(read(myOrderQuery(client, ID))).resolves.toMatchObject({
      number: 1042, zone: { nameEn: 'El Hamra' }, originalCents: 24_000, itemsDiscountCents: 4800, deliveryFeeCents: 1500, deliveryMinutes: 10,
      prepMinutes: 20, acceptedAt: '2026-12-24T12:16:00Z', driver: null, note: 'من غير شطة', address: { label: 'البيت', street: 'شارع الجيش' },
      history: [{ status: 'pending', at: '2026-12-24T12:14:00Z' }, { status: 'accepted', at: '2026-12-24T12:16:00Z' }], isCancelledByMe: false,
      complaints: [{ id: 'c2', kind: 'quality', status: 'open', answer: null }, { id: 'c1', description: 'اتأخر', status: 'resolved', answer: 'آسفين' }],
    })
    expect(calls[0]).toMatchObject({ path: 'orders', query: { id: `eq.${ID}` } })
  })

  it('has the note of an order with a prescription too', async () => {
    const { client } = createStubClient({ body: [full({ note: null, private_note: { note: 'للأطفال' } })] })
    await expect(read(myOrderQuery(client, ID))).resolves.toMatchObject({ note: 'للأطفال' })
  })

  it.each([['user-1', true], ['admin', false], [null, false]])('cancelled by %s', async (actor_id, isMine) => {
    const history = [{ id: 1, to_status: 'pending', created_at: 'a', actor_id: 'user-1' }, { id: 2, to_status: 'cancelled', created_at: 'b', actor_id }]
    const { client } = createStubClient({ body: [full({ status: 'cancelled', history })] })
    await expect(read(myOrderQuery(client, ID))).resolves.toMatchObject({ isCancelledByMe: isMine })
  })

  it('finds nothing under the id of somebody else, and asks nothing about a broken one', async () => {
    const { client, calls } = createStubClient({ body: [] })
    await expect(read(myOrderQuery(client, ID))).rejects.toMatchObject({ code: 'order_not_found' })
    await expect(read(myOrderQuery(client, '12'))).rejects.toMatchObject({ code: 'order_not_found' })
    expect(calls.map(({ path }) => path)).toEqual(['orders', 'prescription_requests', 'service_requests'])
  })

  it('asks again only until it is over', () => {
    const { client } = createStubClient()
    const interval = myOrderQuery(client, ID).refetchInterval as unknown as (query: unknown) => unknown
    expect(['pending', 'picked_up', 'delivered', 'failed'].map((status) => interval({ state: { data: { status } } }))).toEqual([30_000, 30_000, false, false])
    const service = (status: string) => interval({ state: { data: { kind: 'service', status } } })
    expect(['pending', 'approved', 'completed', 'rejected_after_quote'].map(service)).toEqual([30_000, 30_000, false, false])
  })

  it('is cancelled', async () => {
    const { client, calls } = createStubClient()
    await cancelOrder(client, ID)
    expect(calls).toMatchObject([{ path: 'rpc/cancel_order', body: { p_order_id: ID } }])
  })
})

it('says when an order changes, and when the connection is there again', () => {
  let status: (status: string) => void = () => {}
  let change = () => {}
  const channel = {
    on: vi.fn((_: string, __: object, listener: () => void) => { change = listener; return channel }),
    subscribe: vi.fn((listener: (status: string) => void) => { status = listener; return channel }),
  }
  const client = { channel: vi.fn<(name: string) => typeof channel>(() => channel), removeChannel: vi.fn(async () => 'ok') }
  const onChange = vi.fn()
  const onChat = vi.fn()
  const stop = watchMyOrders(client as unknown as LaffaClient, 'user-1', onChange, onChat)
  expect(channel.on.mock.calls[0]?.[1]).toEqual({ event: '*', schema: 'public', table: 'orders', filter: 'customer_id=eq.user-1' })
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

  // The next page opens its own before the old one is gone, and supabase-js gives the same one for the same name.
  watchMyOrders(client as unknown as LaffaClient, 'user-1', onChange, onChat)
  const [first, second] = client.channel.mock.calls.map(([name]) => name)
  expect(first).not.toBe(second)
})
