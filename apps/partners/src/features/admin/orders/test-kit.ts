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
const withDriver = (id: string): Row => ({ driver_id: id, driver_name: DRIVERS[id], driver_phone: '+201000000002' })

/** The number of an order is 1000 and its n. It is fresh, unless a test says when it began to wait. */
export function order(n: number, status: string, more: Row = {}): Row {
  const history = [step(null, 'pending', { actor_id: 'c-1' })]
  if (status !== 'pending') history.push(step('pending', 'accepted'))
  const hasDriver = ['driver_assigned', 'picked_up', 'delivered', 'failed'].includes(status)
  if (hasDriver) history.push(step('accepted', 'driver_assigned', { driver_id: 'd-1', actor_id: 'd-1' }))
  return {
    id: uuid(n), number: 1000 + n, status, store_name: `مشويات ${n}`, store_name_en: `Grills ${n}`, customer_name: 'منى أحمد', customer_id: 'c-1',
    zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', created_at: ago(1), center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
    offer: status === 'accepted' ? { created_at: ago(1) } : null, driver_id: null, driver_name: null, driver_phone: null, ...(hasDriver && withDriver('d-1')),
    store_phone: '0880000001', store_address: 'شارع الجيش', note: null, failure: status === 'failed' ? 'absent' : null, is_returnable: false, prep_minutes: 20,
    cancel_reason: null, items_total_cents: 25_200, delivery_fee_cents: 1500, payment: { cash_due_cents: 26_700 },
    contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3' },
    items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [], line_total_cents: 25_200, position: 1 }], history, ...more,
  }
}
/** Nobody took it for this long. */
export const untaken = (n: number, minutes: number) => order(n, 'accepted', { created_at: ago(minutes + 2), offer: { created_at: ago(minutes) } })

const driver = (id: string, is_available: boolean) => ({ is_available, profile: { id, full_name: DRIVERS[id], phone: '+201000000002' } })

export function createOffice() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    orders: [] as Row[],
    drivers: [driver('d-3', false), driver('d-1', true), driver('d-2', true)],
    settings: { merchant_response_minutes: 10, driver_accept_minutes: 12, failed_orders_alert: 3 } as Row,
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
    if (path === 'drivers') return { body: db.drivers }
    if (path === 'centers') return { body: { max_open_orders_per_driver: 2 } }
    if (path !== 'orders') throw new Error(`The admin reads ${path}.`)
    if (query.id) return { body: db.orders.filter((row) => query.id === `eq.${String(row.id)}`) }
    if (query.number) return { body: db.orders.filter((row) => query.number === `eq.${String(row.number)}`) }
    const statuses = query.status?.slice(4, -1).split(',') ?? []
    return { body: db.orders.filter((row) => statuses.includes(String(row.status))) }
  }

  function write(path: string, body: Row): Reply {
    const target = db.orders.find((row) => row.id === body.p_order_id)
    if (!target) return refuse('order_not_found')
    const history = target.history as Row[]
    const to = (status: string, more: Row = {}, about: Row = {}) => {
      history.push(step(String(target.status), status, { driver_id: more.driver_id ?? target.driver_id, actor_id: ADMIN, ...about }))
      Object.assign(target, { status, offer: null, ...more })
    }
    const nobody = { driver_id: null, driver_name: null, driver_phone: null, offer: { created_at: ago(0) } }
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
    if (method === 'HEAD') return { headers: { 'content-range': `*/${db.failedBefore}` } }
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
