import { createStubClient } from '@laffa/api/stub-client'

import { refuse, type Reply } from '../../dashboard/test-kit'

// Every order in the database, as far as the pages of an admin know them.

type Row = Record<string, unknown>
export const ADMIN = 'user-1'
export const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
export const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const OPEN = ['pending', 'accepted', 'driver_assigned', 'picked_up']
const DRIVERS: Record<string, string> = { 'd-1': 'محمود سيد', 'd-2': 'حسن علي', 'd-3': 'عمر فتحي' }

let steps = 0
export const step = (from_status: string | null, to_status: string, more: Row = {}): Row => ({
  id: ++steps, from_status, to_status, driver_id: null, actor_id: 'm-1', reason: null, created_at: ago(1),
  driver: more.driver_id ? { full_name: DRIVERS[String(more.driver_id)] } : null, ...more,
})
const withDriver = (id: string): Row => ({ driver_id: id, driver_name: DRIVERS[id], driver_phone: '+201000000002', driver: { status: 'active' } })

/** The number of an order is 1000 and its n. It is fresh, unless a test says when it began to wait. */
export function order(n: number, status: string, more: Row = {}): Row {
  const history = [step(null, 'pending', { actor_id: 'c-1' })]
  if (status !== 'pending') history.push(step('pending', 'accepted'))
  const hasDriver = ['driver_assigned', 'picked_up', 'delivered', 'failed'].includes(status)
  if (hasDriver) history.push(step('accepted', 'driver_assigned', { driver_id: 'd-1', actor_id: 'd-1' }))
  return {
    id: uuid(n), number: 1000 + n, status, store_name: `مشويات ${n}`, store_name_en: `Grills ${n}`, customer_name: 'منى أحمد', customer_id: 'c-1',
    zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', created_at: ago(1), center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
    offer: status === 'accepted' ? { created_at: ago(1) } : null, driver_id: null, driver_name: null, driver_phone: null, driver: null, ...(hasDriver && withDriver('d-1')),
    store_phone: '0880000001', store_address: 'شارع الجيش', store: { merchant: { status: 'active' } }, note: null, failure: status === 'failed' ? 'absent' : null, is_returnable: false, prep_minutes: 20,
    cancel_reason: null, items_total_cents: 25_200, delivery_fee_cents: 1500, payment: { cash_due_cents: 26_700 },
    contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3' },
    items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [], line_total_cents: 25_200, position: 1 }], history,
    prescription: null, store_review: null, driver_review: null, complaints: [], ...more,
  }
}
/** Nobody took it for this long. */
export const untaken = (n: number, minutes: number) => order(n, 'accepted', { created_at: ago(minutes + 2), offer: { created_at: ago(minutes) } })

/** The number of a prescription is 1000 and its n, as it will be of its order. It is fresh, unless a test says since when it waits. */
export const prescription = (n: number, more: Row = {}): Row => ({
  id: uuid(n), number: 1000 + n, status: 'pending', store_name: `صيدلية ${n}`, store_name_en: `Pharmacy ${n}`, customer_name: 'منى أحمد', customer_id: 'c-1',
  zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', created_at: ago(1), zone: { center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' } },
  customer_note: 'لو مفيش كلّموني', pharmacist_note: null, status_reason: null, quoted_at: null, expires_at: null, closed_at: null, prep_minutes: null,
  waiting_since: more.created_at ?? ago(1), first_reply_at: null, last_message_at: more.created_at ?? ago(1), closes_at: null, messages: [], past: [], blocked: [], order: null, delivery_fee_cents: 1500,
  store: { phone: '0880000002', address: 'شارع الجيش' }, customer: { phone: '+201000000001' },
  images: [{ image_path: 'prescription/1.webp', position: 0 }, { image_path: 'prescription/2.webp', position: 1 }], items: [], ...more,
})
/** What it has once the pharmacy sent a quote of 281, which is its first reply: both have the same moment, whatever the clock does. */
export const quoted = (minutes: number, at = ago(minutes), end = ago(minutes - 120)): Row => ({
  status: 'quoted', waiting_since: null, first_reply_at: at, last_message_at: at, closes_at: end, quoted_at: at, expires_at: end, prep_minutes: 25, pharmacist_note: 'اسأل دكتورك',
  items: [
    { id: 1, name: 'Augmentin 1g', pieces: 1, unit_price_cents: 18_500, position: 1 }, { id: 2, name: 'Panadol', pieces: 2, unit_price_cents: 4800, position: 2 },
    { id: 3, name: 'Brufen 400', pieces: 1, unit_price_cents: null, position: 3 },
  ],
})

/** A day of Cairo, so many days from now. */
export const day = (ahead: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(Date.now() + ahead * 86_400_000)
const CRAFTSMEN: Record<string, string> = { 'm-1': 'محمد عبد الرحيم', 'm-2': 'سيد حسن', 'm-3': 'عمر فتحي' }
let changes = 0
/** A change of a request for a craftsman. */
export const move = (from_status: string | null, to_status: string, more: Row = {}): Row => ({
  id: ++changes, from_status, to_status, craftsman_id: null, actor_id: ADMIN, created_at: ago(1),
  craftsman: more.craftsman_id ? { full_name: CRAFTSMEN[String(more.craftsman_id)] } : null, ...more,
})
const withCraftsman = (id: string): Row => ({
  craftsman_id: id, craftsman_name: CRAFTSMEN[id], craftsman_phone: '+201000000007', craftsman: { rating_avg: 4.9, rating_count: 86, completed_jobs: 128, profile: { status: 'active' } }, accepted_at: ago(1),
})

/** The number of a request is 1000 and its n. It is for tomorrow at noon, and fresh, unless a test says otherwise. */
export function service(n: number, status: string, more: Row = {}): Row {
  const hasPrice = ['quoted', 'approved', 'completed', 'rejected_after_quote'].includes(status)
  const isTaken = hasPrice || status === 'accepted'
  const hasEnded = ['completed', 'rejected_after_quote', 'cancelled'].includes(status)
  const history = [move(null, 'pending', { actor_id: 'c-1', created_at: ago(9) })]
  if (isTaken) history.push(move('pending', 'accepted', { craftsman_id: 'm-1', actor_id: 'm-1', created_at: ago(8) }))
  if (hasPrice) history.push(move('accepted', 'quoted', { craftsman_id: 'm-1', actor_id: 'm-1', created_at: ago(7) }))
  if (status === 'approved' || status === 'completed') history.push(move('quoted', 'approved', { craftsman_id: 'm-1', actor_id: 'c-1', created_at: ago(5) }))
  if (status === 'completed') history.push(move('approved', 'completed', { craftsman_id: 'm-1', actor_id: 'm-1', created_at: ago(4) }))
  if (status === 'rejected_after_quote') history.push(move('quoted', status, { craftsman_id: 'm-1', actor_id: 'c-1', created_at: ago(4) }))
  return {
    id: uuid(n), number: 1000 + n, status, timing: 'scheduled', scheduled_on: day(1), scheduled_period: 'afternoon', quote_cents: hasPrice ? 35_000 : null, created_at: ago(9),
    trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' }, accepted_at: null, closed_at: hasEnded ? ago(4) : null,
    center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, offer: status === 'pending' ? { created_at: ago(9) } : null, trade_id: 3, customer_id: 'c-1',
    description: 'حنفية المطبخ بتنقط', quote_note: hasPrice ? 'تغيير الخلاط كله' : null, quoted_at: hasPrice ? ago(6) : null,
    craftsman_id: null, craftsman_name: null, craftsman_phone: null, craftsman: null, ...(isTaken && withCraftsman('m-1')),
    contact: { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: '3' },
    photos: [{ photo_path: 'service_photo/1.webp' }], history, quotes: hasPrice ? [{ id: 1, quote_cents: 35_000, created_at: ago(7) }] : [],
    cancel_reason: null, review: null, complaints: [], ...more,
  }
}
const craftsman = (id: string, is_available: boolean) => ({
  is_available, profile: { id, full_name: CRAFTSMEN[id], phone: '+201000000007' }, trades: [{ trade_id: 3 }], subscription: { status: 'active', ends_at: '2099-01-01T00:00:00Z' },
})

const driver = (id: string, is_available: boolean) => ({ is_available, profile: { id, full_name: DRIVERS[id], phone: '+201000000002' } })

export function createOffice() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    orders: [] as Row[],
    prescriptions: [] as Row[],
    services: [] as Row[],
    craftsmen: [craftsman('m-3', false), craftsman('m-2', true), craftsman('m-1', true)],
    /** What the customer called off after somebody had accepted. */
    lateCancels: 0,
    drivers: [driver('d-3', false), driver('d-1', true), driver('d-2', true)],
    settings: { merchant_response_minutes: 10, driver_accept_minutes: 12, craftsman_accept_minutes: 30, subscription_cents: 10_000, failed_orders_alert: 3 } as Row,
    /** What the customer did not take before. */
    failedBefore: 0,
    /** What the database answers to a write in the place of doing it. */
    answer: null as ((path: string) => Reply | undefined) | null,
    /** Reads that fail, by path. */
    broken: [] as string[],
    /** Holds back the answers to writes, until a test lets them go. */
    hold: null as Promise<void> | null,
  }

  function read(path: string, query: Record<string, string>): Reply {
    if (path === 'platform_settings') return { body: db.settings }
    if (path === 'rpc/subscription_counts') return { body: [] }
    if (path === 'drivers') return { body: db.drivers }
    if (path === 'craftsmen') {
      const jobsOf = (id: string) => db.services.filter((row) => row.craftsman_id === id && ['accepted', 'quoted', 'approved'].includes(String(row.status)))
      return { body: db.craftsmen.map((one) => ({ ...one, jobs: jobsOf(one.profile.id) })) }
    }
    if (path === 'centers') return { body: { max_open_orders_per_driver: 2 } }
    const tables: Record<string, Row[]> = { orders: db.orders, prescription_requests: db.prescriptions, service_requests: db.services }
    const rows = tables[path]
    if (!rows) throw new Error(`The admin reads ${path}.`)
    if (query.id) return { body: rows.filter((row) => query.id === `eq.${String(row.id)}`) }
    if (query.number) return { body: rows.filter((row) => query.number === `eq.${String(row.number)}` && query.status !== `neq.${String(row.status)}`) }
    const statuses = query.status?.slice(4, -1).split(',') ?? []
    return { body: rows.filter((row) => statuses.includes(String(row.status))) }
  }

  /** What the functions about requests for craftsmen do. */
  function writeService(path: string, body: Row): Reply {
    const target = db.services.find((row) => row.id === body.p_id)
    if (!target) return refuse('request_not_found')
    const to = (status: string, more: Row = {}, about: Row = {}) => {
      ;(target.history as Row[]).push(move(String(target.status), status, { craftsman_id: more.craftsman_id ?? target.craftsman_id, ...about }))
      Object.assign(target, { status, offer: null, ...more })
    }
    const isAsSeen = target.craftsman_id === (body.p_from_craftsman_id ?? null)
    if (path === 'rpc/assign_service' || path === 'rpc/release_service') {
      if (!isAsSeen || !['pending', 'accepted'].includes(String(target.status))) return refuse('request_changed')
      if (target.status === 'accepted') to('pending', { craftsman_id: null, craftsman_name: null, craftsman_phone: null, craftsman: null, accepted_at: null, offer: { created_at: ago(0) } }, { craftsman_id: target.craftsman_id, craftsman: { full_name: target.craftsman_name } })
      if (path === 'rpc/assign_service') to('accepted', withCraftsman(String(body.p_craftsman_id)))
    }
    if (path === 'rpc/admin_cancel_service') {
      if (!isAsSeen || target.status !== body.p_from_status) return refuse('request_changed')
      to('cancelled', { craftsman_phone: null, cancel_reason: { reason: body.p_reason } })
    }
    if (path === 'rpc/complete_service') {
      if (target.status !== 'approved') return refuse('request_changed')
      to('completed')
    }
    return { status: 204 }
  }

  function write(path: string, body: Row): Reply {
    if (/_service$/.test(path)) return writeService(path, body)
    const target = db.orders.find((row) => row.id === body.p_order_id)
    if (!target) return refuse('order_not_found')
    const history = target.history as Row[]
    const to = (status: string, more: Row = {}, about: Row = {}) => {
      history.push(step(String(target.status), status, { driver_id: more.driver_id ?? target.driver_id, actor_id: ADMIN, ...about }))
      Object.assign(target, { status, offer: null, ...more })
    }
    const nobody = { driver_id: null, driver_name: null, driver_phone: null, driver: null, offer: { created_at: ago(0) } }
    if (path === 'rpc/assign_order' || path === 'rpc/release_order') {
      if (target.driver_id !== (body.p_from_driver_id ?? null)) return refuse('order_changed')
      if (target.status === 'driver_assigned') to('accepted', nobody, { driver_id: target.driver_id, driver: { full_name: target.driver_name } })
      if (path === 'rpc/assign_order') to('driver_assigned', withDriver(String(body.p_driver_id)))
    }
    if (path === 'rpc/admin_cancel_order') {
      if (target.status !== body.p_from_status || target.driver_id !== (body.p_from_driver_id ?? null)) return refuse('order_changed')
      if (target.status === 'picked_up' || !OPEN.includes(String(target.status))) return refuse('order_changed')
      to('cancelled', { driver_phone: null, cancel_reason: { reason: body.p_reason } })
    }
    if (path === 'rpc/mark_delivered') to('delivered', { driver_phone: null })
    if (path === 'rpc/mark_failed') to('failed', { driver_phone: null, failure: body.p_failure })
    return { status: 204 }
  }

  const stub = createStubClient(async ({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests' || path === 'complaints') return { headers: { 'content-range': '*/0' } }
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://private.test/rx.webp' }, headers: { 'content-type': 'application/json' } as Record<string, string> }
    if (db.broken.includes(path)) return { status: 400, body: { code: 'XX000', message: 'broken' } }
    if (method === 'HEAD') return { headers: { 'content-range': `*/${path === 'service_requests' ? db.lateCancels : db.failedBefore}` } }
    if (method === 'GET') return read(path, query)
    await db.hold
    return db.answer?.(path) ?? write(path, body as Row)
  })
  /** Calls the listeners of realtime, as when any order comes or changes. */
  const listeners = new Set<() => void>()
  const channel = {
    on: (_event: string, _filter: object, listener: () => void) => (listeners.add(listener), channel),
    subscribe: () => channel,
  }
  Object.assign(stub.client, { channel: () => channel, removeChannel: async () => (listeners.clear(), 'ok') })
  return {
    db,
    client: stub.client,
    change: () => listeners.forEach((listener) => listener()),
    reads: (path: string) => stub.calls.filter((call) => call.method === 'GET' && call.path === path).length,
    writes: () => stub.calls.filter(({ method, path }) => method === 'POST' && path.startsWith('rpc/')).map(({ path, body }) => ({ path, body })),
  }
}
