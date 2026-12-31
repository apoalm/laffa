import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, test } from 'vitest'

import { adminOrderQuery } from './admin-orders'
import { myOrderQuery, myOrdersQuery, myPastOrdersQuery } from './my-orders'
import { doneOrdersQuery, openOrdersQuery, orderQuery, type StoreWork, workTab } from './orders'
import {
  acceptQuote, cancelPrescription, declineQuote, prescriptionPriceQuery, quotedCents, quotePrescription, rejectPrescription, requestPrescription,
} from './prescriptions'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const request = (more: object = {}) => ({
  id: ID, number: 1050, status: 'quoted', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', created_at: '2026-12-24T12:14:00Z', quoted_at: '2026-12-24T12:20:00.123456+00:00',
  expires_at: '2026-12-24T14:20:00Z', closed_at: null, prep_minutes: 20, customer_note: 'علبة واحدة', pharmacist_note: 'اسأل دكتورك', status_reason: null,
  waiting_since: null, closes_at: '2026-12-24T14:20:00Z', first_reply_at: '2026-12-24T12:17:00Z', customer_unread: 2, pharmacy_unread: 1, messages: [{ body: 'عندك Otrivin؟' }],
  images: [{ image_path: 'prescription/2.webp', position: 2 }, { image_path: 'prescription/1.webp', position: 1 }],
  items: [{ id: 2, name: 'Brufen', pieces: 1, unit_price_cents: null, position: 2 }, { id: 1, name: 'Panadol', pieces: 2, unit_price_cents: 4800, position: 1 }],
  customer_name: 'منى أحمد', store_id: 'p1', store_name: 'صيدلية', store_name_en: null, address_id: 'home', zone_id: 3,
  store: { logo_path: null, section: { color: 'teal', icon: 'pill' } }, ...more,
})
const mine = (id: string, created_at: string, more: object = {}) => ({
  id, request_id: null, number: 1, status: 'accepted', store_id: 's', store_name: 'S', store_name_en: null, center_id: 7, created_at, store: null, payment: null, items: [],
  prescription: null, ...more,
})
const theirs = (id: string, created_at: string) => ({
  id, number: 1, status: 'pending', customer_name: 'منى', zone_name_ar: 'أ', zone_name_en: 'A', items_total_cents: 1, created_at, accepted_at: null, prep_minutes: null,
  driver_name: null, driver_phone: null, is_returnable: true, returned_at: null, failure: null, status_reason: null, cancel_reason: null, items: [{ count: 1 }], prescription: null,
})
const both = (orders: unknown, prescriptions: unknown) =>
  createStubClient(({ path }) => ({ body: path === 'orders' ? orders : path === 'service_requests' ? [] : prescriptions }))
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

describe('the customer', () => {
  it('has prescriptions among their orders, the newest first', async () => {
    const { client, calls } = both([mine('late', '2026-12-24T13:00:00Z'), mine('early', '2026-12-24T11:00:00Z')], [request()])
    const rows = await read<{ id: string; kind: string }[]>(myOrdersQuery(client, 'user-1'))
    expect(rows.map(({ id, kind }) => [id, kind])).toEqual([['late', 'order'], [ID, 'prescription'], ['early', 'order']])
    expect(calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ customer_id: 'eq.user-1', status: 'in.(pending,quoted)' })
  })

  it('has the old ones in pages that miss none', async () => {
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}T12:00:00Z`
    const orders = Array.from({ length: 20 }, (_, index) => mine(`o${index}`, day(28 - index)))
    const { client, calls } = createStubClient(({ path, query }) => {
      const before = query.created_at?.slice(3) ?? '9'
      const rows = path === 'orders' ? orders : [request({ id: 'rx-new', status: 'expired', created_at: day(29) }), request({ id: 'rx-old', status: 'declined', created_at: day(5) })]
      return { body: rows.filter((row) => row.created_at < before) }
    })
    const { pages } = await new QueryClient().fetchInfiniteQuery({ ...myPastOrdersQuery(client, 'user-1'), pages: 3 })
    expect(pages.map((page) => page.length)).toEqual([20, 2])
    expect(pages.flat().map(({ id }) => id)).toEqual(['rx-new', ...orders.map(({ id }) => id), 'rx-old'])
    // An accepted one is there as its order.
    expect(calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ status: 'in.(declined,rejected,cancelled,expired)', limit: '20' })
  })

  it('finds a prescription under the id that its order will have', async () => {
    const { client } = both([], [request()])
    await expect(read(myOrderQuery(client, ID))).resolves.toMatchObject({
      kind: 'prescription', number: 1050, status: 'quoted', storeId: 'p1', addressId: 'home', zoneId: 3, note: 'علبة واحدة', pharmacistNote: 'اسأل دكتورك',
      closesAt: '2026-12-24T14:20:00Z', waitingSince: null, unread: 2, quotedAt: '2026-12-24T12:20:00.123456+00:00', photos: ['prescription/1.webp', 'prescription/2.webp'],
      items: [{ name: 'Panadol', pieces: 2, unitCents: 4800 }, { name: 'Brufen', unitCents: null }],
    })
    await expect(read(myOrderQuery(both([], []).client, ID))).rejects.toMatchObject({ code: 'order_not_found' })
  })

  it('is read as its order if it was accepted in between', async () => {
    let isThere = false
    const row = mine('o', 'now', { note: null, private_note: null, history: [], complaints: [], contact: null, driver_name: null, prescription: { created_at: 'a', quoted_at: 'b', closed_at: 'c', customer_note: 'x', customer_unread: 4 } })
    const { client } = createStubClient(({ path }) => {
      if (path === 'orders') return { body: isThere ? [row] : [] }
      // Nobody asked for a craftsman under this id.
      if (path !== 'prescription_requests') return { body: [] }
      isThere = true
      return { body: [request({ status: 'accepted' })] }
    })
    await expect(read(myOrderQuery(client, ID))).resolves.toMatchObject({ kind: 'order', isFromPrescription: true, unread: 4, note: 'x', prescription: { createdAt: 'a', quotedAt: 'b', closedAt: 'c' } })
  })

  it('asks again as long as an answer may come', () => {
    const interval = myOrderQuery(createStubClient().client, ID).refetchInterval as unknown as (query: unknown) => unknown
    const statuses = ['pending', 'quoted', 'accepted', 'declined', 'expired', 'rejected', 'cancelled']
    expect(statuses.filter((status) => interval({ state: { data: { kind: 'prescription', status } } }))).toEqual(['pending', 'quoted'])
  })

  it('sends one, and answers its quote', async () => {
    const { client, calls } = createStubClient(({ path }) => (path === 'rpc/request_prescription' ? { body: ID } : { status: 204 }))
    const sent = { requestId: 'r', storeId: 'p1', addressId: 'home', photos: ['prescription/1.webp'], note: '' }
    await expect(requestPrescription(client, { ...sent, userId: 'user-1' })).resolves.toBe(ID)
    await expect(requestPrescription(client, { ...sent, userId: 'somebody else' })).rejects.toMatchObject({ code: 'not_authenticated' })
    await cancelPrescription(client, ID)
    await declineQuote(client, ID, 'seen')
    await acceptQuote(client, { id: ID, quotedAt: 'seen', addressId: 'home', couponCode: null, totalCents: 11_100, walletCents: 0 })
    await acceptQuote(client, { id: ID, quotedAt: 'seen', addressId: 'home', couponCode: 'TEN', totalCents: 9100, walletCents: 1000 })
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/request_prescription', { p_request_id: 'r', p_store_id: 'p1', p_address_id: 'home', p_photos: ['prescription/1.webp'], p_note: '' }],
      ['rpc/cancel_prescription', { p_id: ID }],
      ['rpc/decline_prescription_quote', { p_id: ID, p_quoted_at: 'seen' }],
      ['rpc/accept_prescription_quote', { p_id: ID, p_quoted_at: 'seen', p_address_id: 'home', p_total_cents: 11_100, p_wallet_cents: 0 }],
      ['rpc/accept_prescription_quote', { p_id: ID, p_quoted_at: 'seen', p_address_id: 'home', p_total_cents: 9100, p_wallet_cents: 1000, p_coupon_code: 'TEN' }],
    ])
  })

  it('hears the price from the database', async () => {
    const answer = {
      state: 'open', lines: [], items_original_cents: 9600, items_discount_cents: 0, order_offer_id: null, offer_discount_cents: 0, items_total_cents: 9600,
      delivery_fee_cents: 1500, total_cents: 11_100, min_order_cents: 0, max_order_cents: 100_000, is_below_min: false, is_over_max: false, next_offer: null,
      coupon: null, wallet_balance_cents: 3000, wallet_cents: 3000, cash_due_cents: 8100, quoted_at: 'seen',
    }
    const { client, calls } = createStubClient({ body: answer })
    const wanted = { id: ID, quotedAt: 'seen', addressId: 'home', couponCode: 'TEN', usesWallet: true }
    await expect(read(prescriptionPriceQuery(client, wanted))).resolves.toMatchObject({ totalCents: 11_100, walletCents: 3000, cashDueCents: 8100 })
    expect(calls[0]).toMatchObject({ path: 'rpc/price_prescription', body: { p_id: ID, p_address_id: 'home', p_coupon_code: 'TEN', p_use_wallet: true } })
    // The numbers of a quote say nothing about the corrected one.
    expect(prescriptionPriceQuery(client, wanted).queryKey).not.toEqual(prescriptionPriceQuery(client, { ...wanted, quotedAt: 'later' }).queryKey)
  })
})

describe('the pharmacy', () => {
  it('has prescriptions among its orders, the oldest first', async () => {
    const { client, calls } = both([theirs('early', '2026-12-24T11:00:00Z'), theirs('late', '2026-12-24T13:00:00Z')], [request({ status: 'pending' })])
    const work = await read<StoreWork[]>(openOrdersQuery(client, 'p1'))
    expect(work.map(({ id }) => id)).toEqual(['early', ID, 'late'])
    expect(work[1]).toMatchObject({ kind: 'prescription', customerName: 'منى أحمد', zone: { nameEn: 'El Hamra' }, unread: 1, firstReplyAt: '2026-12-24T12:17:00Z', lastMessage: { body: 'عندك Otrivin؟' } })
    // Only the newest message comes along.
    expect(calls.find(({ path }) => path === 'prescription_requests')?.query).toMatchObject({ 'messages.order': 'created_at.desc', 'messages.limit': '1' })
    for (const { query } of calls) expect(query.select).not.toMatch(/customer_id|address_id|request_id/)
    const { pages } = await new QueryClient().fetchInfiniteQuery(doneOrdersQuery(client, 'p1'))
    expect(pages[0]?.map(({ id }) => id)).toEqual(['late', ID, 'early'])
  })

  it('opens one under its id', async () => {
    const { client } = createStubClient(({ path }) => (path === 'orders' ? { status: 406, body: { code: 'PGRST116', message: 'no rows' } } : { body: [request()] }))
    await expect(read(orderQuery(client, ID))).resolves.toMatchObject({ kind: 'prescription', customerName: 'منى أحمد' })
  })

  it('still sees the photos and the note once it is an order, as admins do', async () => {
    const prescription = { customer_note: 'علبة واحدة', pharmacy_unread: 3, past: [], images: [{ image_path: 'prescription/2.webp', position: 2 }, { image_path: 'prescription/1.webp', position: 1 }] }
    const { client } = createStubClient({ body: { ...theirs('o', 'now'), note: null, private_note: null, prescription, items: [] } })
    await expect(read(orderQuery(client, ID))).resolves.toMatchObject({ kind: 'order', isFromPrescription: true, unread: 3, note: 'علبة واحدة', prescriptionPaths: ['prescription/1.webp', 'prescription/2.webp'] })
    const row = { ...theirs('o', 'now'), store_name: 'S', store: { merchant: { status: 'active' } }, center: { id: 1, name_ar: 'ق', name_en: 'Q' }, note: null, private_note: null, prescription, items: [], history: [], contact: null, payment: null, offer: null, store_review: null, driver_review: null, complaints: [] }
    await expect(read(adminOrderQuery(createStubClient({ body: [row] }).client, ID))).resolves.toMatchObject({ note: 'علبة واحدة', prescriptionPaths: ['prescription/1.webp', 'prescription/2.webp'] })
  })

  it('has one again when the customer asks for something after the quote', () =>
    expect(workTab({ kind: 'prescription', status: 'quoted', waitingSince: 'now' } as StoreWork)).toBe('new'))

  test.each([['pending', 'new'], ['quoted', 'active'], ['declined', 'done'], ['rejected', 'done'], ['cancelled', 'done'], ['expired', 'done']] as const)('%s is %s', (status, tab) =>
    expect(workTab({ kind: 'prescription', status, waitingSince: null } as StoreWork)).toBe(tab))

  it('answers through the database', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    const items = [{ name: 'Panadol', pieces: 2, price_cents: 4800 }, { name: 'Brufen', pieces: 1, price_cents: null }]
    await quotePrescription(client, ID, { items, minutes: 20, note: null }, null, null)
    await quotePrescription(client, ID, { items, minutes: 20, note: 'اسأل دكتورك' }, 'seen', 'just now')
    await rejectPrescription(client, ID, 'مش متوفر')
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/quote_prescription', { p_id: ID, p_items: items, p_prep_minutes: 20 }],
      ['rpc/read_prescription_messages', { p_id: ID, p_seen: 'just now' }],
      ['rpc/quote_prescription', { p_id: ID, p_items: items, p_prep_minutes: 20, p_note: 'اسأل دكتورك', p_quoted_at: 'seen' }],
      ['rpc/reject_prescription', { p_id: ID, p_reason: 'مش متوفر' }],
    ])
  })
})

it('adds up what the pharmacy has', () => {
  expect(quotedCents([{ id: 1, name: 'a', pieces: 2, unitCents: 4800 }, { id: 2, name: 'b', pieces: 1, unitCents: null }])).toBe(9600)
})
