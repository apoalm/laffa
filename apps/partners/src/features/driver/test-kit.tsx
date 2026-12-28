import { createStubClient } from '@laffa/api/stub-client'

import type { Reply } from '../dashboard/test-kit'
import { createWallet } from '../wallet/test-kit'

// A driver in the database, as far as the pages of a driver know it.

type Row = Record<string, unknown>
const ME = 'user-1'
export const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

/** An order that waits for a driver. */
export const offer = (n: number, more: Row = {}): Row => ({
  order_id: uuid(n), store_name: `مشويات ${n}`, store_name_en: `Grills ${n}`, store_zone_ar: 'المحطة', store_zone_en: 'El Mahatta', zone_ar: 'الحمراء',
  zone_en: 'El Hamra', pay_store_cents: 25_200, collect_cents: 26_700, earn_cents: 1500, ready_at: inMinutes(12), ...more,
})
/** The number of an order is 1000 and its n. */
export const order = (n: number, status: string, more: Row = {}): Row => ({
  id: uuid(n), number: 1000 + n, status, driver_id: ME, store_name: `مشويات ${n}`, store_name_en: `Grills ${n}`, zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  items_total_cents: 25_200, delivery_fee_cents: 1500, is_returnable: false, returned_at: null, failure: null, accepted_at: inMinutes(-8), prep_minutes: 20,
  delivered_at: status === 'delivered' ? '2026-12-24T12:10:00Z' : null, created_at: `2026-12-24T10:${String(n).padStart(2, '0')}:00Z`,
  payment: { cash_due_cents: 26_700 }, history: [{ id: 3, to_status: 'driver_assigned', actor_id: ME }], entries: [], complaints: [],
  store_phone: '0880000001', store_address: 'شارع الجيش', customer_name: 'منى أحمد', note: 'رنّ عليا', has_prescription: false,
  contact: ['driver_assigned', 'picked_up'].includes(status)
    ? { phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3', latitude: 27.44, longitude: 30.81 }
    : null,
  items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [{ group: 'الحجم', name: 'كبير' }], line_total_cents: 25_200, position: 1 }],
  ...more,
})
/** What a driver wrote about a store that did not repay them. */
export const report = (n: number, more: Row = {}): Row => ({
  id: `report-${n}`, description: 'المحل مش راضي', status: 'open', resolution: null, created_at: `2026-12-24T12:0${n}:00Z`, ...more,
})
export const byLaffa = { history: [{ id: 3, to_status: 'driver_assigned', actor_id: 'admin' }] }

/** A read that goes wrong at once. supabase-js tries again for seconds after a 500. */
export const BROKEN: Reply = { status: 400, body: { code: 'XX000', message: 'broken' } }

const isInHand = (row: Row) => row.status === 'driver_assigned' || row.status === 'picked_up'
const isOpen = (row: Row) => isInHand(row) || (row.status === 'failed' && row.is_returnable === true && !row.returned_at)

export function createDriver() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    isAvailable: true,
    maxOpenOrders: 2,
    hasBalance: true,
    freeUntil: '2100-02-24T21:59:59Z' as string | null,
    offers: [] as Row[],
    orders: [] as Row[],
    /** What the database answers to a write in the place of doing it. */
    answer: null as ((path: string) => Reply | undefined) | null,
    /** Every read fails. */
    isDown: false,
    /** What one read answers in the place of the rows. */
    answerRead: null as ((path: string, query: Record<string, string>) => Reply | undefined) | null,
  }
  const wallet = createWallet()
  const state = () => {
    if (!db.isAvailable) return 'off'
    if (db.orders.filter(isInHand).length >= db.maxOpenOrders) return 'full'
    return db.hasBalance ? 'ready' : 'low_balance'
  }

  function read(path: string, query: Record<string, string>): Reply {
    if (path === 'rpc/my_driving') {
      return {
        body: {
          state: state(), open_orders: db.orders.filter(isInHand).length, max_open_orders: db.maxOpenOrders, fee_cents: 300, free_until: db.freeUntil,
          center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
        },
      }
    }
    if (path === 'order_offers') return { body: state() === 'ready' ? db.offers : [] }
    if (path !== 'orders') throw new Error(`The driver reads ${path}.`)
    const mine = db.orders.filter((row) => row.driver_id === ME)
    if (query.id) return { body: mine.filter((row) => query.id === `eq.${String(row.id)}`) }
    return { body: mine.filter((row) => isOpen(row) === query.or?.includes('picked_up')) }
  }

  function write(path: string, body: Row): Reply {
    if (path === 'drivers') {
      db.isAvailable = body.is_available === true
      return { body: { profile_id: ME } }
    }
    const id = body.p_order_id
    if (path === 'rpc/claim_order') {
      const index = db.offers.findIndex((row) => row.order_id === id)
      if (index < 0) return { status: 400, body: { code: 'P0001', message: 'order_taken' } }
      db.offers.splice(index, 1)
      db.orders.push(order(Number(String(id).slice(-12)), 'driver_assigned'))
      return { status: 204 }
    }
    const target = db.orders.find((row) => row.id === id && row.driver_id === ME)
    if (!target) return { status: 400, body: { code: 'P0001', message: 'order_not_found' } }
    if (path === 'rpc/report_unpaid_return') {
      const reports = target.complaints as Row[]
      if (reports.some(({ status }) => status === 'open')) return { status: 400, body: { code: 'P0001', message: 'complaint_exists' } }
      reports.push(report(reports.length + 1, { description: body.p_description }))
      return { body: 'new' }
    }
    if (path === 'rpc/mark_picked_up') target.status = 'picked_up'
    if (path === 'rpc/mark_delivered') Object.assign(target, { status: 'delivered', delivered_at: new Date().toISOString(), contact: null })
    if (path === 'rpc/mark_failed') Object.assign(target, { status: 'failed', failure: body.p_failure, contact: null })
    return { status: 204 }
  }

  const stub = createStubClient((call) => {
    const { method, path, query, body } = call
    if (method === 'GET' || path === 'rpc/my_driving') {
      return db.isDown ? { status: 500, body: {} } : (db.answerRead?.(path, query) ?? wallet.reply(call) ?? read(path, query))
    }
    return db.answer?.(path) ?? wallet.reply(call) ?? write(path, body as Row)
  })
  /** Calls the listeners of realtime, as when an order comes or changes. */
  const listeners = new Set<() => void>()
  const channel = {
    on: (_event: string, _filter: object, listener: () => void) => (listeners.add(listener), channel),
    subscribe: () => channel,
  }
  Object.assign(stub.client, { channel: () => channel, removeChannel: async () => (listeners.clear(), 'ok') })
  return {
    db,
    wallet: wallet.db,
    client: stub.client,
    change: () => listeners.forEach((listener) => listener()),
    isListening: () => listeners.size > 0,
    writes: () => stub.calls.filter(({ method, path }) => method !== 'GET' && path !== 'rpc/my_driving').map(({ path, body }) => ({ path, body })),
  }
}
