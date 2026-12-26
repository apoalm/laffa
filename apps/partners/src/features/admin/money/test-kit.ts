import { createStubClient } from '@laffa/api/stub-client'

import { refuse, type Reply } from '../../dashboard/test-kit'
import { entry, topup as sentTopup } from '../../wallet/test-kit'

// The money of everybody in the database, as far as the pages of an admin know it.

type Row = Record<string, unknown>
export const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const center = { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }
const person = (n: number, role: string, name: string, more: Row = {}): Row => ({
  id: uuid(n), role, full_name: name, phone: `+20100000000${n}`, status: 'active', store: null, driver: role === 'driver' ? { center } : null, craftsman: null, ...more,
})
export const people = {
  driver: person(1, 'driver', 'محمود سيد'),
  merchant: person(2, 'merchant', 'صاحب المحل', { store: { name: 'مشويات التجربة', center } }),
  customer: person(3, 'customer', 'منى أحمد'),
}
type Who = keyof typeof people
/** The number of a transfer is its n. */
export const topup = (n: number, who: Who, more: Row = {}): Row => ({
  ...sentTopup(uuid(n), 'pending'), receipt_path: `topup_receipt/${n}.webp`, profile: people[who], created_at: `2026-12-26T10:0${n}:00Z`, ...more,
})

export function createTill() {
  /** A test changes it before it opens a page, and the pages write to it. */
  const db = {
    topups: [] as Row[],
    balances: { driver: 0, merchant: 0, customer: 0 } as Record<Who, number>,
    entries: [] as Row[],
    /** What stores sold, by the first day of the month. */
    months: {} as Record<string, Row[]>,
    /** What the database answers to a write in the place of doing it. */
    answer: null as ((path: string) => Reply | undefined) | null,
    /** Reads that fail, by path and the column they look at. */
    broken: [] as string[],
  }
  const whoIs = (id: unknown) => (Object.keys(people) as Who[]).find((who) => people[who].id === id)!

  function listWallets({ p_side, p_query = '' }: Record<string, string>): Row[] {
    return (Object.keys(people) as Who[])
      .map((who) => ({ who, row: people[who], cents: db.balances[who] }))
      .filter(({ who, cents }) => (p_side === 'owing' ? cents < 0 : p_side === 'credit' ? cents > 0 && who !== 'customer' : true))
      .map(({ row, cents }) => ({
        profile_id: row.id, name: (row.store as Row | null)?.name ?? row.full_name, role: row.role, phone: row.phone,
        center_ar: row.role === 'customer' ? null : center.name_ar, center_en: row.role === 'customer' ? null : center.name_en, balance_cents: cents,
        last_topup_at: row.role === 'merchant' ? '2026-12-03T10:00:00Z' : null,
      }))
      .filter(({ name, phone }) => `${String(name)} ${String(phone)}`.includes(p_query))
  }

  function read(path: string, query: Record<string, string>): (Reply & { headers?: Record<string, string> }) | undefined {
    if (db.broken.some((one) => one === path || Object.keys(query).some((column) => one === `${path}?${column}`))) {
      return { status: 400, body: { code: 'XX000', message: 'broken' } }
    }
    const waiting = db.topups.filter(({ status }) => status === 'pending')
    if (path === 'topup_requests') {
      if (query.id?.startsWith('eq.')) return { body: db.topups.find(({ id }) => query.id === `eq.${String(id)}`) ?? null }
      if (query.profile_id) {
        return { body: db.topups.filter((row) => query.id !== `neq.${String(row.id)}` && query.profile_id === `eq.${String((row.profile as Row).id)}`) }
      }
      return { body: waiting, headers: { 'content-range': `*/${waiting.length}` } }
    }
    if (path === 'profiles') return { body: people[whoIs(query.id?.slice(3))] ?? null }
    if (path === 'wallet_balances') {
      const cents = db.balances[whoIs(query.profile_id?.slice(3))]
      return { body: cents ? { balance_cents: cents } : null }
    }
    if (path === 'wallet_entries') return { body: db.entries }
    if (path === 'rpc/commission_month') return { body: db.months[query.p_month ?? ''] ?? [] }
    if (path === 'rpc/list_wallets') return { body: listWallets(query) }
    if (path === '/functions/v1/signed-media-url') return { body: { url: 'https://private.test/receipt.webp' }, headers: { 'content-type': 'application/json' } }
    if (path === 'partner_applications') return { headers: { 'content-range': '*/0' } }
    if (path === 'platform_settings') return { body: { merchant_response_minutes: 10, driver_accept_minutes: 10, failed_orders_alert: 3 } }
    return { body: [] }
  }

  /** The names of the requests that were written already. */
  const written = new Set<unknown>()
  function write(path: string, body: Row): Reply {
    if (path === 'rpc/review_topup') {
      const target = db.topups.find(({ id }) => id === body.p_topup_id)!
      if (target.status !== 'pending') return refuse('topup_changed')
      Object.assign(target, { status: body.p_approve ? 'approved' : 'rejected', rejection_reason: body.p_reason ?? null })
      return { status: 204 }
    }
    if (written.has(body.p_request_id)) return { status: 204 }
    written.add(body.p_request_id)
    const cents = path === 'rpc/record_payout' ? -Number(body.p_amount_cents) : Number(body.p_amount_cents)
    db.balances[whoIs(body.p_profile_id)] += cents
    db.entries.unshift(entry(100 + db.entries.length, path === 'rpc/record_payout' ? 'payout' : 'adjustment', cents, {
      reason: body.p_reason ?? null, payout_method: body.p_method ?? null, by: { full_name: 'Hoda' },
    }))
    return { status: 204 }
  }

  const stub = createStubClient(({ method, path, query, body }) => {
    if (method === 'GET' || method === 'HEAD' || path.startsWith('/functions/')) return read(path, query)!
    const reply = db.answer?.(path)
    // The work is done, and only the answer gets lost.
    if (reply?.status === 503) write(path, body as Row)
    return reply ?? write(path, body as Row)
  })
  return {
    db,
    client: stub.client,
    writes: () => stub.calls.filter(({ path }) => /^rpc\/(review|record|adjust)/.test(path)).map(({ path, body }) => ({ path, body: body as Row })),
  }
}
