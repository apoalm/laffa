import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { commissionMonthQuery, monthOrdersQuery, mySalesQuery, statementsQuery } from './commission'
import { createStubClient } from './stub-client'

const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>

describe('the statements of a store', () => {
  it('are one for each month, the newest first', async () => {
    const { client, calls } = createStubClient({
      body: [{ month: '2026-11-01', orders_count: 62, sales_cents: 840_000, commission_bps: 1000, commission_cents: 84_000 }],
    })
    await expect(read(statementsQuery(client, 's'))).resolves.toEqual([
      { month: '2026-11', ordersCount: 62, salesCents: 840_000, rateBps: 1000, commissionCents: 84_000 },
    ])
    expect(calls[0]).toMatchObject({ path: 'commission_statements', query: { store_id: 'eq.s', order: 'month.desc' } })
  })

  it('have no line for this month, which is counted now', async () => {
    const { client, calls } = createStubClient({ body: [{ orders_count: 38, sales_cents: 520_000, commission_bps: 1000, commission_cents: 52_000 }] })
    await expect(read(mySalesQuery(client, '2026-12'))).resolves.toEqual({ ordersCount: 38, salesCents: 520_000, rateBps: 1000, commissionCents: 52_000 })
    expect(calls[0]).toMatchObject({ method: 'GET', path: 'rpc/my_sales' })
  })
})

describe('the orders behind a statement', () => {
  const row = (n: number) => ({ id: `o${n}`, number: 1000 + n, items_total_cents: 25_200, delivered_at: `2026-11-20T10:${String(59 - n).padStart(2, '0')}:00Z` })

  it('are those that were delivered in the month of Cairo', async () => {
    const { client, calls } = createStubClient(({ query }) => ({
      body: query.delivered_at?.includes('lt.2026-11-20') ? [row(31)] : Array.from({ length: 30 }, (_, index) => row(index + 1)),
    }))
    const observer = new InfiniteQueryObserver(new QueryClient(), monthOrdersQuery(client, 's', '2026-11'))
    const { data: first } = await observer.refetch()
    expect(first?.pages[0]?.[0]).toEqual({ id: 'o1', number: 1001, cents: 25_200, deliveredAt: '2026-11-20T10:58:00Z' })
    expect(calls[0]?.query).toMatchObject({
      store_id: 'eq.s', status: 'eq.delivered', order: 'delivered_at.desc', delivered_at: 'gte.2026-10-31T22:00:00.000Z&lt.2026-11-30T22:00:00.000Z',
    })
    const { data, hasNextPage } = await observer.fetchNextPage()
    expect(data?.pages.map((page) => page.length)).toEqual([30, 1])
    expect(hasNextPage).toBe(false)
  })
})

describe('a month of every store', () => {
  it('comes with what each has now', async () => {
    const { client, calls } = createStubClient({
      body: [{
        store_id: 's', merchant_id: 'm', name: 'مشويات', orders_count: 62, sales_cents: 840_000, commission_bps: 1000, commission_cents: 84_000, balance_cents: -42_000,
      }],
    })
    await expect(read(commissionMonthQuery(client, '2026-11'))).resolves.toEqual([
      { storeId: 's', merchantId: 'm', name: 'مشويات', ordersCount: 62, salesCents: 840_000, rateBps: 1000, commissionCents: 84_000, balanceCents: -42_000 },
    ])
    expect(calls[0]).toMatchObject({ method: 'GET', path: 'rpc/commission_month', query: { p_month: '2026-11-01' } })
  })
})
