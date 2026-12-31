import { createStubClient } from '@laffa/api/stub-client'

import type { Reply } from '../dashboard/test-kit'
import { createWallet } from '../wallet/test-kit'

// A craftsman in the database, as far as the pages of a craftsman know it.

type Row = Record<string, unknown>
const ME = 'user-1'
const CUSTOMER = 'customer-1'
export const uuid = (n: number) => `00000000-0000-4000-d000-${String(n).padStart(12, '0')}`
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
/** A day in Cairo, counted from today. */
export const day = (ahead: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(Date.now() + ahead * 86_400_000)
const tomorrow = () => ({ timing: 'scheduled', scheduled_on: day(1), scheduled_period: 'afternoon' })

/** A request that waits for a craftsman. */
export const offer = (n: number, more: Row = {}): Row => ({
  request_id: uuid(n), trade_id: 1, zone_ar: `منطقة ${n}`, zone_en: `Zone ${n}`, description: `حنفية بتنقط ${n}`, created_at: inMinutes(-5), ...tomorrow(), ...more,
})
/** One that is, or was, with the craftsman. Its number is 1000 and its n. */
export const job = (n: number, status: string, more: Row = {}): Row => {
  const isOpen = ['accepted', 'quoted', 'approved'].includes(status)
  const isPriced = ['quoted', 'approved', 'completed', 'rejected_after_quote'].includes(status)
  return {
    id: uuid(n), number: 1000 + n, status, craftsman_id: ME, customer_id: CUSTOMER, ...tomorrow(), quote_cents: isPriced ? 35_000 : null,
    quote_note: isPriced ? 'تغيير الخلاط' : null, quoted_at: isPriced ? '2026-12-30T10:00:00.123456+00:00' : null, created_at: `2026-12-24T10:${String(n).padStart(2, '0')}:00Z`,
    closed_at: isOpen ? null : '2026-12-24T12:10:00Z', trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' },
    history: [{ id: 1, to_status: 'pending', actor_id: CUSTOMER }, { id: 2, to_status: 'accepted', actor_id: ME }], description: 'حنفية المطبخ بتنقط',
    // As the policies have it: both go away with the last step.
    photos: isOpen ? [{ photo_path: 'service_photo/1.webp' }] : [],
    contact: isOpen
      ? { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3', latitude: 27.44, longitude: 30.81 }
      : null,
    complaints: [], ...more,
  }
}
export const review = (n: number, stars: number, comment: string | null, more: Row = {}): Row => ({
  request_id: uuid(n), reviewer_name: `عميل ${n}`, stars, comment, reply: null, is_hidden: false, created_at: `2026-12-2${n}T10:00:00Z`, ...more,
})
export const byLaffa = { history: [{ id: 2, to_status: 'accepted', actor_id: 'admin' }] }
export const cancelledBy = (actor_id: string) => ({ history: [{ id: 2, to_status: 'accepted', actor_id: ME }, { id: 3, to_status: 'cancelled', actor_id }] })
export { CUSTOMER }

/** A read that goes wrong at once. supabase-js tries again for seconds after a 500. */
export const BROKEN: Reply = { status: 400, body: { code: 'XX000', message: 'broken' } }
const refused = (message: string): Reply => ({ status: 400, body: { code: 'P0001', message } })

const isOpen = (row: Row) => ['accepted', 'quoted', 'approved'].includes(String(row.status))

export function createCraftsman() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    isAvailable: true,
    trades: [{ id: 1, name_ar: 'سباك', name_en: 'Plumber', icon: 'droplet' }, { id: 2, name_ar: 'تكييف', name_en: 'AC repair', icon: 'snowflake' }] as Row[],
    subscription: { status: 'active', ends_at: '2100-03-25T22:00:00Z', renews: true, price_cents: 10_000 as number | null },
    offers: [] as Row[],
    photos: [] as Row[],
    jobs: [] as Row[],
    canReport: true,
    /** What customers see of the craftsman. */
    profile: { photo_path: 'craftsman_photo/1.webp' as string | null, rating_avg: 4.9 as number | null, rating_count: 86, completed_jobs: 128 },
    /** The newest first. */
    reviews: [] as Row[],
    /** What the database answers to a write in the place of doing it. */
    answer: null as ((path: string) => Reply | undefined) | null,
    /** Every read fails. */
    isDown: false,
    /** What one read answers in the place of the rows. */
    answerRead: null as ((path: string, query: Record<string, string>) => Reply | undefined) | null,
    /** Reads of this path take longer than the others. */
    slow: null as string | null,
  }
  const wallet = createWallet()
  const state = () => (db.subscription.status === 'expired' ? 'expired' : db.isAvailable ? 'ready' : 'off')
  const hasNowRoom = () => !db.jobs.some((row) => isOpen(row) && row.timing === 'now')

  function read(path: string, query: Record<string, string>): Reply {
    if (path === 'rpc/my_crafting') {
      return {
        body: {
          state: state(), has_now_room: hasNowRoom(), center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, trades: db.trades, subscription: db.subscription,
        },
      }
    }
    if (path === 'rpc/service_actions') return { body: [{ can_review: false, can_complain: db.canReport }] }
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://private.test/photo.webp' }, headers: { 'content-type': 'application/json' } } as Reply
    if (path === 'service_request_offers') return { body: state() === 'ready' ? db.offers.filter((row) => row.timing !== 'now' || hasNowRoom()) : [] }
    if (path === 'service_request_photos') return { body: db.photos }
    if (path === 'craftsmen') return { body: db.profile }
    if (path === 'craftsman_reviews') return { body: db.reviews }
    if (path !== 'service_requests') throw new Error(`The craftsman reads ${path}.`)
    const mine = db.jobs.filter((row) => row.craftsman_id === ME)
    if (query.id) return { body: mine.filter((row) => query.id === `eq.${String(row.id)}`) }
    return { body: mine.filter((row) => isOpen(row) === query.status?.includes('accepted')) }
  }

  function write(path: string, body: Row): Reply {
    if (path === 'craftsmen') {
      db.isAvailable = body.is_available === true
      return { body: { profile_id: ME } }
    }
    if (path === 'rpc/set_subscription_renewal') {
      db.subscription.renews = body.p_renews === true
      return { status: 204 }
    }
    const id = body.p_id
    if (path === 'rpc/reply_to_review') {
      Object.assign(db.reviews.find((row) => row.request_id === id)!, { reply: body.p_reply })
      return { status: 204 }
    }
    if (path === 'rpc/claim_service') {
      const index = db.offers.findIndex((row) => row.request_id === id)
      if (index < 0) return refused('request_taken')
      const [taken] = db.offers.splice(index, 1)
      db.jobs.push(job(Number(String(id).slice(-12)), 'accepted', { timing: taken?.timing, scheduled_on: taken?.scheduled_on, scheduled_period: taken?.scheduled_period }))
      return { status: 204 }
    }
    const target = db.jobs.find((row) => row.id === id && row.craftsman_id === ME)
    if (!target) return refused('request_not_found')
    if (path === 'rpc/quote_service') {
      if ((target.quoted_at ?? undefined) !== body.p_quoted_at) return refused('service_quote_changed')
      Object.assign(target, { status: 'quoted', quote_cents: body.p_cents, quote_note: body.p_note, quoted_at: new Date().toISOString() })
    }
    if (path === 'rpc/complete_service') Object.assign(target, { status: 'completed', closed_at: new Date().toISOString(), contact: null, photos: [] })
    if (path === 'rpc/open_service_complaint') {
      const reports = target.complaints as Row[]
      if (reports.some(({ status }) => status === 'open')) return refused('complaint_exists')
      reports.push({ id: `report-${reports.length + 1}`, kind: body.p_kind, description: body.p_description, status: 'open', resolution: null, created_at: new Date().toISOString() })
      return { body: 'new' }
    }
    return { status: 204 }
  }

  const READS = ['rpc/my_crafting', 'rpc/service_actions', '/functions/v1/signed-media-url']
  const stub = createStubClient(async (call) => {
    const { method, path, query, body } = call
    if (path === db.slow) await new Promise((resolve) => setTimeout(resolve, 250))
    if (method === 'GET' || READS.includes(path)) {
      return db.isDown ? { status: 500, body: {} } : (db.answerRead?.(path, query) ?? wallet.reply(call) ?? read(path, query))
    }
    return db.answer?.(path) ?? wallet.reply(call) ?? write(path, body as Row)
  })
  /** Calls the listeners of realtime, as when a request comes or changes. */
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
    writes: () => stub.calls.filter(({ method, path }) => method !== 'GET' && !READS.includes(path)).map(({ path, body }) => ({ path, body })),
  }
}
