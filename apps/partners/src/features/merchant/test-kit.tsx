import { createStubClient } from '@laffa/api/stub-client'

import type { Reply } from '../dashboard/test-kit'
import { createWallet } from '../wallet/test-kit'

// A store in the database, as far as the pages of a merchant know it.

export const ids = {
  store: 's', grills: 'c1', drinks: 'c2', kofta: 'p1', juice: 'p2',
}
const names = (en: string) => ({ name_ar: `${en} ar`, name_en: en })
type Row = Record<string, unknown> & { id: string }

const category = (id: string, name: string, position: number): Row => ({ id, name, name_en: null, is_hidden: false, position })
const product = (id: string, category_id: string, name: string, price_cents: number, more: object = {}): Row => ({
  id, category_id, name, name_en: null, description: null, image_path: null, sale_unit: 'piece', price_cents, is_available: true,
  requires_prescription: false, updated_at: '2026-12-24T10:00:00.123456+00:00', groups: [], ...more,
})
export const order = (id: string, number: number, status: string, more: object = {}): Row => ({
  id, number, status, customer_name: 'منى أحمد', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', items_total_cents: 25200,
  created_at: '2026-12-24T10:00:00Z', accepted_at: null, prep_minutes: null, driver_name: null, driver_phone: null, is_returnable: true,
  returned_at: null, failure: null, status_reason: null, note: null, items_original_cents: 25200, items_discount_cents: 0,
  offer_discount_cents: 0,
  items: [{ id: 1, name: 'كفتة', pieces: 2, grams: null, options: [{ group: 'الحجم', name: 'كبير' }], line_total_cents: 25200, position: 1 }],
  ...more,
})

/** Something to wait for, and what ends the waiting. */
export function createHold() {
  let release = () => {}
  const hold = new Promise<void>((resolve) => (release = resolve))
  return { hold, release: () => release() }
}

export function createStore() {
  const store = {
    id: ids.store, name: 'مشويات التجربة', name_en: null, description: null, description_en: null, phone: '01000000001',
    address: 'شارع الجيش', logo_path: null as string | null, cover_path: null as string | null, min_order_cents: 0, is_paused: false,
    zone_id: 3, center_id: 1, center: { id: 1, ...names('El Qusiya') } as object | null,
    section: { id: 4, ...names('Restaurants'), icon: 'utensils', color: 'yellow', allows_prescription: false } as object | null,
    hours: [] as { weekday: number; opens_at: string; closes_at: string }[],
  }
  /** A test changes it before it opens a page, and the pages write to it. */
  const tables = {
    stores: [store] as Row[],
    zones: [{ id: '3', ...names('El Hamra') }, { id: '5', ...names('El Mahatta') }].map((zone) => ({ ...zone, id: Number(zone.id) })) as unknown as Row[],
    store_categories: [category(ids.grills, 'مشويات', 1), category(ids.drinks, 'مشروبات', 2)],
    products: [product(ids.kofta, ids.grills, 'كفتة', 12000), product(ids.juice, ids.drinks, 'ليمون', 2500, { is_available: false })],
    offers: [] as Row[],
    orders: [] as Row[],
    profiles: [{ id: 'user-1', full_name: 'Hoda' }] as Row[],
  }
  const state = {
    /** What the database answers to a write in the place of doing it. */
    answer: null as ((path: string) => Reply | undefined) | null,
    /** Every read fails. */
    isDown: false,
    /** Writes wait for it, as on a slow line. */
    hold: null as Promise<void> | null,
    /** Reads of these tables fail. */
    fails: [] as string[],
  }
  const isOpen = (row: Row) =>
    ['pending', 'accepted', 'driver_assigned', 'picked_up'].includes(String(row.status)) ||
    (row.status === 'failed' && row.is_returnable === true && !row.returned_at)

  function read(path: string, query: Record<string, string>): Reply {
    const rows = tables[path as keyof typeof tables] ?? []
    if (path === 'stores') return { body: { ...store } }
    if (query.id) {
      const row = rows.find(({ id }) => query.id === `eq.${id}`)
      return row ? { body: { ...row } } : { status: 406, body: { code: 'PGRST116', message: 'no rows' } }
    }
    if (path === 'orders') {
      const wantsOpen = query.or?.includes('pending')
      return { body: rows.filter((row) => isOpen(row) === wantsOpen).map((row) => ({ ...row, items: [{ count: (row.items as unknown[]).length }] })) }
    }
    return { body: [...rows].sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0)) }
  }

  function write(method: string, path: string, query: Record<string, string>, body: Record<string, unknown>): Reply {
    if (path === 'rpc/save_store_hours') {
      store.hours = body.p_hours as typeof store.hours
      return { status: 204 }
    }
    if (path === 'rpc/reorder_menu') {
      const list = body.p_list === 'categories' ? tables.store_categories : tables.products
      for (const row of list) {
        const index = (body.p_ids as string[]).indexOf(row.id)
        if (index >= 0) row.position = index + 1
      }
      return { status: 204 }
    }
    if (path === 'rpc/save_product') return { body: body.p_id ?? 'new-product' }
    const orderId = body?.p_order_id
    if (orderId) {
      const target = tables.orders.find(({ id }) => id === orderId)!
      if (path === 'rpc/accept_order') Object.assign(target, { status: 'accepted', prep_minutes: body.p_prep_minutes, accepted_at: new Date().toISOString() })
      if (path === 'rpc/reject_order') Object.assign(target, { status: 'rejected', status_reason: body.p_reason })
      if (path === 'rpc/confirm_return') target.returned_at = new Date().toISOString()
      return { status: 204 }
    }
    const rows = tables[path as keyof typeof tables]
    const id = query.id?.replace('eq.', '')
    if (method === 'PATCH') Object.assign(rows.find((row) => row.id === id)!, body)
    if (method === 'DELETE') rows.splice(rows.findIndex((row) => row.id === id), 1)
    if (method === 'POST') rows.push({ is_hidden: false, stopped_at: null, ...body, id: 'new' })
    return { body: { id: id ?? 'new' } }
  }

  const wallet = createWallet()
  const stub = createStubClient(async (call) => {
    const { method, path, query, body } = call
    if (method === 'GET') return state.isDown || state.fails.includes(path) ? { status: 500, body: {} } : (wallet.reply(call) ?? read(path, query))
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://private.test/rx.webp' }, headers: { 'content-type': 'application/json' } }
    if (state.hold) await state.hold
    return state.answer?.(path) ?? wallet.reply(call) ?? write(method, path, query, body as Record<string, unknown>)
  })
  /** Calls the listeners of realtime, as when an order changes. */
  const realtime = { change: () => {}, isOpen: false }
  const channel = {
    on: (_event: string, _filter: object, listener: () => void) => ((realtime.change = listener), channel),
    subscribe: () => ((realtime.isOpen = true), channel),
  }
  Object.assign(stub.client, { channel: () => channel, removeChannel: async () => ((realtime.isOpen = false), 'ok') })
  return {
    store, tables, state, realtime, wallet: wallet.db, client: stub.client,
    writes: () => stub.calls.filter(({ method }) => method !== 'GET'),
    reads: (path: string) => stub.calls.filter((call) => call.method === 'GET' && call.path === path),
  }
}
