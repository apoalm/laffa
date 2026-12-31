import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { complaintQuery, customerQuery, doneComplaintsQuery, openComplaintsQuery, reportUnpaidReturn, resolveComplaint } from './complaints'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const CUSTOMER = '00000000-0000-4000-a000-000000000009'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const summary = (more: object = {}) => ({
  id: ID, kind: 'missing_item', status: 'open', created_at: '2026-12-26T12:00:00Z', resolved_at: null, reporter: { id: CUSTOMER, full_name: 'منى أحمد', phone: '+201000000001' },
  order: { id: 'o', number: 1042, store_name: 'مشويات', store_name_en: 'Grills' }, ...more,
})
const entry = (type: string, amount_cents: number, complaint_id: string | null = null) => ({ type, amount_cents, complaint_id })
const order = (more: object = {}) => ({
  id: 'o', number: 1042, store_name: 'مشويات', store_name_en: 'Grills', customer_id: CUSTOMER, status: 'delivered', delivered_at: '2026-12-26T11:00:00Z',
  returned_at: null, is_returnable: false, created_at: '2026-12-26T10:00:00Z', store_phone: '0880000001', store_address: 'المحطة', items_total_cents: 25_200, delivery_fee_cents: 1500,
  center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, payment: { cash_due_cents: 19_700, wallet_cents: 3000, coupon_discount_cents: 4000 }, entries: [entry('order_payment', -3000)],
  items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [], line_total_cents: 25_200, position: 1 }], ...more,
})
const full = (more: object = {}, about: object = {}) =>
  summary({ description: 'الليمون مجاش', resolution: null, by: null, photos: [{ photo_path: 'complaint_photo/1.webp' }], order: order(about), ...more })

describe('the lists', () => {
  it('has those that wait, the oldest first', async () => {
    const { client, calls } = createStubClient({ body: [summary(), summary({ id: 'two', kind: 'refund_refused' })] })
    await expect(read(openComplaintsQuery(client))).resolves.toEqual([
      {
        id: ID, kind: 'missing_item', status: 'open', at: '2026-12-26T12:00:00Z', resolvedAt: null, isByDriver: false, orderNumber: 1042, storeName: 'مشويات',
        storeNameEn: 'Grills', reporterName: 'منى أحمد', about: 'order', role: 'customer',
      },
      expect.objectContaining({ id: 'two', isByDriver: true, role: 'driver' }),
    ])
    expect(calls[0]).toMatchObject({ path: 'complaints', query: { status: 'eq.open', order: 'created_at.asc,id.asc' } })
    expect(openComplaintsQuery(client).refetchInterval).toBe(60_000)
  })

  it('has those that were answered, the last one first', async () => {
    const { client, calls } = createStubClient({ body: [summary({ status: 'resolved', resolved_at: '2026-12-26T13:00:00Z' })] })
    const query = doneComplaintsQuery(client)
    await new QueryClient().fetchInfiniteQuery(query)
    expect(calls[0]).toMatchObject({ query: { status: 'neq.open', order: 'resolved_at.desc', limit: '30' } })
    const page = Array.from({ length: 30 }, () => ({ resolvedAt: '2026-12-26T13:00:00Z' })) as never
    expect(query.getNextPageParam(page, [page], null, [])).toBe('2026-12-26T13:00:00Z')
    expect(query.getNextPageParam([], [], null, [])).toBeNull()
  })
})

describe('a complaint about a job', () => {
  const request = (more: object = {}) => ({
    id: 'r', number: 1036, trade_name_ar: 'سباك', trade_name_en: 'Plumber', trade: { icon: 'droplet' }, customer_id: CUSTOMER, craftsman_id: 'm-1', status: 'completed', quote_cents: 35_000,
    quote_note: 'تغيير الخلاط', created_at: '2026-12-26T09:00:00Z', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
    contact: { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: null }, craftsman: { profile: { full_name: 'محمد', phone: '+201000000007' } }, ...more,
  })
  const about = (more: object = {}, reported: object = {}) => ({
    ...full({ kind: 'overcharged', description: 'طلب 100 زيادة', ...more }), order: null, request: request(reported),
  })
  const answering = (row: object) =>
    createStubClient(({ method, path }) => (method === 'HEAD' ? { headers: { 'content-range': `*/${path === 'complaints' ? 2 : 1}` } } : { body: path === 'complaints' ? row : [] }))

  it('is in the lists with its request, and says who wrote it', async () => {
    const craftsman = { reporter: { id: 'm-1', full_name: 'محمد', phone: '+2010' }, kind: 'other', id: 'two' }
    const { client } = createStubClient({ body: [about(), about(craftsman)] })
    await expect(read(openComplaintsQuery(client))).resolves.toEqual([
      {
        id: ID, kind: 'overcharged', status: 'open', at: '2026-12-26T12:00:00Z', resolvedAt: null, reporterName: 'منى أحمد', about: 'service', role: 'customer', number: 1036,
        trade: { nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' },
      },
      expect.objectContaining({ id: 'two', about: 'service', role: 'craftsman' }),
    ])
  })

  it('has both sides and what they agreed on, and no money', async () => {
    const { client, calls } = answering(about())
    const found = await read(complaintQuery(client, ID))
    expect(found).toMatchObject({
      about: 'service', description: 'طلب 100 زيادة', photos: ['complaint_photo/1.webp'], reporter: { id: CUSTOMER }, answer: null,
      request: {
        id: 'r', status: 'completed', quote: { cents: 35_000, work: 'تغيير الخلاط' }, zone: { nameEn: 'El Hamra' }, center: { id: 7 },
        contact: { street: 'شارع المدارس' }, customer: { id: CUSTOMER, name: 'منى أحمد', phone: '+201000000001', cancelledBefore: 1 },
        craftsman: { id: 'm-1', name: 'محمد', phone: '+201000000007', complaintsBefore: 2 },
      },
    })
    expect(found).not.toHaveProperty('maxRefundCents')
    // What customers said about them before this one. Their own reports are about customers.
    expect(calls.find(({ method, path }) => method === 'HEAD' && path === 'complaints')?.query).toMatchObject({
      'request.craftsman_id': 'eq.m-1', reporter_id: 'neq.m-1', created_at: 'lt.2026-12-26T12:00:00Z',
    })
  })
})

describe('a complaint', () => {
  const answering = (row: object, failed = 0) =>
    createStubClient(({ method, path }) =>
      method === 'HEAD' ? { headers: { 'content-range': `*/${failed}` } } : path === 'complaints' ? { body: row } : { body: [] },
    )

  it('has everything that an answer needs', async () => {
    const { client, calls } = answering(full(), 3)
    await expect(read(complaintQuery(client, ID))).resolves.toMatchObject({
      id: ID, description: 'الليمون مجاش', photos: ['complaint_photo/1.webp'], answer: null, reporter: { name: 'منى أحمد', phone: '+201000000001' }, failedBefore: 3,
      paidCents: 22_700, couponCents: 4000, maxRefundCents: 22_700, refundedCents: 0, isChargedToStore: false,
      order: { id: 'o', customerId: CUSTOMER, status: 'delivered', itemsCents: 25_200, feeCents: 1500, isReturned: false, store: { phone: '0880000001' } },
    })
    expect(calls.find(({ method }) => method === 'HEAD')).toMatchObject({
      path: 'orders', query: { customer_id: `eq.${CUSTOMER}`, status: 'eq.failed', created_at: 'lt.2026-12-26T10:00:00Z' },
    })
  })

  it('leaves less to give back when another one about the order gave some', async () => {
    const { client } = answering(full({}, { entries: [entry('refund', 10_000, 'other'), entry('store_refund', -10_000, 'other')] }))
    await expect(read(complaintQuery(client, ID))).resolves.toMatchObject({ maxRefundCents: 12_700, refundedCents: 0, isChargedToStore: false })
  })

  it('says what its own answer gave', async () => {
    const { client } = answering(
      full(
        { status: 'resolved', resolution: 'عندك حق', resolved_at: '2026-12-26T13:00:00Z', by: { full_name: 'هدى' } },
        { entries: [entry('refund', 2500, ID), entry('store_refund', -2500, ID)] },
      ),
    )
    await expect(read(complaintQuery(client, ID))).resolves.toMatchObject({ answer: 'عندك حق', byName: 'هدى', refundedCents: 2500, isChargedToStore: true })
  })

  it('of a driver says whether the store has the items', async () => {
    const { client, calls } = answering(full({ kind: 'refund_refused' }, { status: 'failed', is_returnable: true, delivered_at: null, returned_at: '2026-12-26T12:30:00Z' }))
    await expect(read(complaintQuery(client, ID))).resolves.toMatchObject({ isByDriver: true, order: { isReturned: true, itemsCents: 25_200 } })
    // What the customer did before has nothing to do with it.
    expect(calls.some(({ method }) => method === 'HEAD')).toBe(false)
  })

  it('that is not there', async () => {
    const { client } = answering(null as never)
    await expect(read(complaintQuery(client, ID))).rejects.toMatchObject({ code: 'complaint_not_found' })
    await expect(read(complaintQuery(client, 'x'))).rejects.toMatchObject({ code: 'complaint_not_found' })
  })
})

it('sends an answer, and a report', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await resolveComplaint(client, { id: ID, accept: true, answer: 'عندك حق', refundCents: 2500, chargeStore: true })
  await reportUnpaidReturn(client, { orderId: 'o', description: 'مش راضي' })
  expect(calls).toMatchObject([
    { path: 'rpc/resolve_complaint', body: { p_complaint_id: ID, p_accept: true, p_answer: 'عندك حق', p_refund_cents: 2500, p_charge_store: true } },
    { path: 'rpc/report_unpaid_return', body: { p_order_id: 'o', p_description: 'مش راضي' } },
  ])
})

describe('a customer', () => {
  const customer = { id: CUSTOMER, full_name: 'منى أحمد', phone: '+201000000001', status: 'active', created_at: '2026-11-03T10:00:00Z' }

  it('has what they did so far', async () => {
    const { client, calls } = createStubClient(({ method, path, query }) => {
      if (method === 'HEAD') return { headers: { 'content-range': `*/${path === 'complaints' ? 2 : path === 'service_requests' ? (query.status === 'eq.cancelled' ? 1 : 5) : query.status === 'eq.failed' ? 3 : 14}` } }
      return path === 'profiles' ? { body: customer } : { body: [{ center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' } }] }
    })
    await expect(read(customerQuery(client, CUSTOMER))).resolves.toEqual({
      id: CUSTOMER, name: 'منى أحمد', phone: '+201000000001', isSuspended: false, since: '2026-11-03T10:00:00Z', center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' },
      delivered: 14, failed: 3, jobs: 5, cancelledJobs: 1, complaints: 2,
    })
    expect(calls.find(({ path }) => path === 'profiles')?.query).toMatchObject({ id: `eq.${CUSTOMER}`, role: 'eq.customer' })
  })

  it('belongs to the town of their last request for a craftsman if they never ordered', async () => {
    const { client } = createStubClient(({ method, path }) =>
      method === 'HEAD' ? { headers: { 'content-range': '*/0' } } : path === 'profiles' ? { body: customer } : { body: path === 'service_requests' ? [{ center: { id: 7, name_ar: 'أ', name_en: 'A' } }] : [] },
    )
    await expect(read(customerQuery(client, CUSTOMER))).resolves.toMatchObject({ center: { id: 7 }, jobs: 0 })
  })

  it('may have ordered nothing yet, or not be there', async () => {
    const { client } = createStubClient(({ method, path }) =>
      method === 'HEAD' ? { headers: { 'content-range': '*/0' } } : path === 'profiles' ? { body: { ...customer, status: 'suspended' } } : { body: [] },
    )
    await expect(read(customerQuery(client, CUSTOMER))).resolves.toMatchObject({ isSuspended: true, center: null, delivered: 0 })
    const nobody = createStubClient({ body: null })
    await expect(read(customerQuery(nobody.client, CUSTOMER))).rejects.toMatchObject({ code: 'customer_not_found' })
    await expect(read(customerQuery(nobody.client, 'x'))).rejects.toMatchObject({ code: 'customer_not_found' })
  })
})
