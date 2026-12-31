import { createStubClient } from '@laffa/api/stub-client'

import { refuse, type Reply } from '../../dashboard/test-kit'

// The complaints in the database, and one customer, as far as the pages of an admin know them.

type Row = Record<string, unknown>
export const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
export const CUSTOMER = uuid(900)
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const people = {
  craftsman: { id: uuid(902), full_name: 'محمد عبد الرحيم', phone: '+201000000007' },
  customer: { id: CUSTOMER, full_name: 'منى أحمد', phone: '+201000000001' },
  driver: { id: uuid(901), full_name: 'محمود سيد', phone: '+201000000002' },
}

/** The number of its order is 1000 and its n. The customer paid 267 pounds: 237 in cash and 30 from the wallet. */
export function complaint(n: number, more: Row = {}, order: Row = {}): Row {
  const isByDriver = more.kind === 'refund_refused'
  return {
    id: uuid(n), kind: 'missing_item', status: 'open', created_at: ago(40), resolved_at: null, resolution: null, by: null,
    description: isByDriver ? 'المحل مش راضي يرجّع الفلوس' : 'ليمون بالنعناع مجاش', reporter: isByDriver ? people.driver : people.customer,
    photos: isByDriver ? [] : [{ photo_path: 'complaint_photo/1.webp' }, { photo_path: 'complaint_photo/2.webp' }],
    order: {
      id: uuid(100 + n), number: 1000 + n, store_name: `مشويات ${n}`, store_name_en: `Grills ${n}`, customer_id: CUSTOMER, status: isByDriver ? 'failed' : 'delivered',
      delivered_at: isByDriver ? null : '2026-12-26T12:41:00Z', returned_at: null, created_at: '2026-12-26T12:00:00Z', store_phone: '0880000001', store_address: 'المحطة',
      items_total_cents: 25_200, delivery_fee_cents: 1500, center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, payment: { cash_due_cents: 23_700, wallet_cents: 3000, coupon_discount_cents: 0 },
      entries: [], ...order,
      items: [
        { id: 1, name: 'كفتة مشوية', pieces: 2, grams: null, options: [], line_total_cents: 22_700, position: 1 },
        { id: 2, name: 'ليمون بالنعناع', pieces: 1, grams: null, options: [], line_total_cents: 2500, position: 2 },
      ],
    },
    ...more,
  }
}

/** About the job of a plumber who agreed on 350 pounds. The number of its request is 1000 and its n. */
export function jobComplaint(n: number, more: Row = {}, request: Row = {}): Row {
  const isByCraftsman = more.kind === 'not_paid' || more.kind === 'no_show'
  return {
    id: uuid(n), kind: 'overcharged', status: 'open', created_at: ago(40), resolved_at: null, resolution: null, by: null, order: null,
    description: isByCraftsman ? 'خلصت الشغل ودفع 200 بس' : 'طلب 100 زيادة', reporter: isByCraftsman ? people.craftsman : people.customer,
    photos: isByCraftsman ? [] : [{ photo_path: 'complaint_photo/1.webp' }],
    request: {
      id: uuid(200 + n), number: 1000 + n, trade_name_ar: 'سباك', trade_name_en: 'Plumber', trade: { icon: 'droplet' }, customer_id: CUSTOMER, craftsman_id: people.craftsman.id, status: 'completed',
      quote_cents: 35_000, quote_note: 'تغيير الخلاط كله', created_at: '2026-12-26T09:00:00Z', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
      contact: { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: null }, craftsman: { profile: people.craftsman }, ...request,
    },
    ...more,
  }
}

export function createDesk() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    complaints: [] as Row[],
    customer: { ...people.customer, status: 'active', created_at: '2026-11-03T10:00:00Z' } as Row,
    counts: { delivered: 14, failed: 3, complaints: 2, jobs: 5, cancelledJobs: 1 },
    balance: 2500,
    /** What the database answers to a write in the place of doing it. */
    answer: null as (() => Reply) | null,
    /** Reads that fail, by path. */
    broken: [] as string[],
  }
  const count = (n: number) => ({ headers: { 'content-range': `*/${n}` } })

  function read(method: string, path: string, query: Record<string, string>): Reply & { headers?: Record<string, string> } {
    if (db.broken.includes(path)) return { status: 400, body: { code: 'XX000', message: 'broken' } }
    if (path === 'partner_applications' || path === 'topup_requests') return count(0)
    if (path === 'platform_settings') return { body: { merchant_response_minutes: 10, driver_accept_minutes: 10, failed_orders_alert: 3 } }
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://private.test/photo.webp' }, headers: { 'content-type': 'application/json' } }
    if (path === 'profiles') return { body: query.id === `eq.${CUSTOMER}` ? db.customer : null }
    if (path === 'wallet_balances') return { body: { balance_cents: db.balance } }
    if (path === 'complaints') {
      if (method === 'HEAD') return count(db.counts.complaints)
      if (query.id) return { body: db.complaints.find(({ id }) => query.id === `eq.${String(id)}`) ?? null }
      return { body: db.complaints.filter(({ status }) => (query.status === 'eq.open') === (status === 'open')) }
    }
    if (path === 'service_requests' && method === 'HEAD') return count(query.status === 'eq.completed' ? db.counts.jobs : db.counts.cancelledJobs)
    if (path === 'orders' && method === 'HEAD') return count(query.status === 'eq.failed' ? db.counts.failed : db.counts.delivered)
    if (path === 'orders' && query.customer_id) return { body: [{ center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' } }] }
    return { body: [] }
  }

  function write(path: string, body: Row): Reply {
    if (path === 'rpc/set_account_status') {
      db.customer.status = body.p_status
      return { status: 204 }
    }
    const target = db.complaints.find(({ id }) => id === body.p_complaint_id)
    if (target?.status !== 'open') return refuse('complaint_changed')
    const cents = Number(body.p_refund_cents)
    const isByDriver = target.kind === 'refund_refused'
    const order = target.order as Row
    if (cents > 0) (order.entries as Row[]).push({ type: isByDriver ? 'failed_order_compensation' : 'refund', amount_cents: cents, complaint_id: target.id })
    if (body.p_charge_store) (order.entries as Row[]).push({ type: 'store_refund', amount_cents: -cents, complaint_id: target.id })
    if (cents > 0 && isByDriver) order.returned_at = ago(0)
    Object.assign(target, { status: body.p_accept ? 'resolved' : 'rejected', resolution: body.p_answer, resolved_at: ago(0), by: { full_name: 'Hoda' } })
    return { status: 204 }
  }

  const stub = createStubClient(({ method, path, query, body }) => {
    if (method === 'GET' || method === 'HEAD' || path.startsWith('/functions/')) return read(method, path, query)
    return db.answer?.() ?? write(path, body as Row)
  })
  return {
    db,
    client: stub.client,
    writes: () => stub.calls.filter(({ method, path }) => method === 'POST' && path.startsWith('rpc/')).map(({ path, body }) => ({ path, body: body as Row })),
  }
}
