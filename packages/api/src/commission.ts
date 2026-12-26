import { monthRange } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { ADMIN_MONEY_KEY } from './admin-money'
import { type LaffaClient, send } from './client'
import { WALLET_KEY } from './wallet'

// What a month of a store costs. A month is that of Cairo, written as "2026-11".

export type Sales = {
  /** What was delivered. */
  ordersCount: number
  /** After the offers of the store, without the delivery. */
  salesCents: number
  rateBps: number
  commissionCents: number
}
export type Statement = Sales & { month: string }

type SalesRow = { orders_count: number; sales_cents: number; commission_bps: number; commission_cents: number }
const toSales = (row: SalesRow): Sales => ({
  ordersCount: row.orders_count, salesCents: row.sales_cents, rateBps: row.commission_bps, commissionCents: row.commission_cents,
})
const firstDay = (month: string) => `${month}-01`

/** The months that are over and in which the store sold something, the newest first. */
export function statementsQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'statements', storeId],
    async queryFn(): Promise<Statement[]> {
      const { data } = await send(
        client
          .from('commission_statements')
          .select('month, orders_count, sales_cents, commission_bps, commission_cents')
          .eq('store_id', storeId)
          .order('month', { ascending: false }),
      )
      return (data ?? []).map((row) => ({ month: row.month.slice(0, 7), ...toSales(row) }))
    },
  })
}

/** This month so far, for the merchant who is signed in. `month` is the one that runs: at midnight the old numbers are not those of the new one. */
export function mySalesQuery(client: LaffaClient, month: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'sales', month],
    async queryFn(): Promise<Sales> {
      const { data } = await send(client.rpc('my_sales', {}, { get: true }))
      const row = data?.[0]
      return row ? toSales(row) : { ordersCount: 0, salesCents: 0, rateBps: 0, commissionCents: 0 }
    },
  })
}

export type SoldOrder = { id: string; number: number; cents: number; deliveredAt: string }

const PAGE_SIZE = 30

/** The orders behind a statement, the newest first. */
export function monthOrdersQuery(client: LaffaClient, storeId: string, month: string) {
  const { from, to } = monthRange(month)
  return infiniteQueryOptions({
    queryKey: [...WALLET_KEY, 'month-orders', storeId, month],
    async queryFn({ pageParam }): Promise<SoldOrder[]> {
      const { data } = await send(
        client
          .from('orders')
          .select('id, number, items_total_cents, delivered_at')
          .eq('store_id', storeId)
          .eq('status', 'delivered')
          .gte('delivered_at', from)
          .lt('delivered_at', pageParam)
          .order('delivered_at', { ascending: false })
          .limit(PAGE_SIZE),
      )
      return (data ?? []).map((row) => ({ id: row.id, number: row.number, cents: row.items_total_cents, deliveredAt: row.delivered_at ?? '' }))
    },
    initialPageParam: to,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.deliveredAt ?? null)),
  })
}

export type StoreMonth = Sales & {
  storeId: string
  merchantId: string
  name: string
  /** What the wallet of the merchant has now. */
  balanceCents: number
}

/** Every store of a month that is over, the biggest commission first. Admins only. */
export function commissionMonthQuery(client: LaffaClient, month: string) {
  return queryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'commission', month],
    async queryFn(): Promise<StoreMonth[]> {
      const { data } = await send(client.rpc('commission_month', { p_month: firstDay(month) }, { get: true }))
      return (data ?? []).map((row) => ({
        storeId: row.store_id, merchantId: row.merchant_id, name: row.name, ...toSales(row), balanceCents: row.balance_cents,
      }))
    },
  })
}
