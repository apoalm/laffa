import type { Reply } from '../dashboard/test-kit'

// Money in the database, as far as the pages of a partner know it. The kits of both dashboards ask it first.

type Row = Record<string, unknown>
type Call = { method: string; path: string; query: Record<string, string>; body: unknown }

export const entry = (id: number, type: string, amount_cents: number, more: Row = {}): Row => ({
  id, type, amount_cents, created_at: '2026-12-26T12:41:00Z', reason: null, payout_method: null, order: null, topup: null, statement: null, by: null, ...more,
})
export const topup = (id: string, status: string, more: Row = {}): Row => ({
  id, status, amount_cents: 10_000, method: 'instapay', created_at: '2026-12-26T12:10:00Z', rejection_reason: null, ...more,
})

export const statement = (month: string, orders_count: number, sales_cents: number, more: Row = {}): Row => ({
  month: `${month}-01`, orders_count, sales_cents, commission_bps: 1000, commission_cents: sales_cents / 10, ...more,
})

export function createWallet() {
  const db = {
    balance: 0,
    /** The newest first, like the topups. */
    entries: [] as Row[],
    topups: [] as Row[],
    /** The months that are over, the newest first, and the one that runs. */
    statements: [] as Row[],
    sales: { orders_count: 0, sales_cents: 0, commission_bps: 1000, commission_cents: 0 },
    /** What was sold in the month that is open. */
    sold: [] as Row[],
    accounts: { instapay: 'laffa@instapay', vodafone_cash: '01000000009' } as { instapay: string | null; vodafone_cash: string | null },
  }
  function reply({ method, path, query, body }: Call): (Reply & { headers?: Record<string, string> }) | undefined {
    if (path === 'wallet_balances') return { body: db.balance === 0 ? null : { balance_cents: db.balance } }
    if (path === 'wallet_entries') return { body: db.entries }
    if (path === 'commission_statements') return { body: db.statements }
    if (path === 'rpc/my_sales') return { body: [db.sales] }
    if (path === 'orders' && query.delivered_at) return { body: db.sold }
    if (path === 'rpc/topup_accounts') return { body: [db.accounts] }
    if (path === 'topup_requests' && method === 'GET') return { body: db.topups }
    if (path === '/functions/v1/upload-media') return { body: { path: 'topup_receipt/new.webp' }, headers: { 'content-type': 'application/json' } }
    if (path === 'rpc/request_topup') {
      const { p_amount_cents, p_method } = body as Row
      db.topups.unshift(topup('new', 'pending', { amount_cents: p_amount_cents, method: p_method }))
      return { body: 'new' }
    }
  }
  return { db, reply }
}
