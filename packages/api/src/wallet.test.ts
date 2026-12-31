import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { createStubClient } from './stub-client'
import { balanceQuery, myTopupsQuery, requestTopup, topupAccountsQuery, walletEntriesQuery } from './wallet'

const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>
const entry = (id: number, type: string, amount_cents: number, more: object = {}) => ({
  id, type, amount_cents, created_at: '2026-12-26T12:41:00Z', reason: null, payout_method: null, order: null, topup: null, statement: null, period_starts_on: null, by: null, ...more,
})
const topup = (id: string, status: string, more: object = {}) => ({
  id, amount_cents: 10_000, method: 'instapay', status, created_at: '2026-12-26T12:10:00Z', rejection_reason: null, ...more,
})

describe('a balance', () => {
  it('is what the database adds up', async () => {
    const { client, calls } = createStubClient({ body: { balance_cents: 8700 } })
    await expect(read(balanceQuery(client, 'user-1'))).resolves.toBe(8700)
    expect(calls[0]).toMatchObject({ path: 'wallet_balances', query: { profile_id: 'eq.user-1' } })
  })

  it('is nothing for a wallet without entries', async () => {
    await expect(read(balanceQuery(createStubClient({ body: null }).client, 'user-1'))).resolves.toBe(0)
  })
})

describe('entries', () => {
  it('say what moved, and why', async () => {
    const { client, calls } = createStubClient({
      body: [
        entry(9, 'order_fee', -300, { order: { number: 1042 } }),
        entry(8, 'commission', -84_000, { statement: { month: '2026-11-01', commission_bps: 1000, sales_cents: 840_000 } }),
        entry(7, 'topup', 10_000, { topup: { method: 'vodafone_cash' } }),
        entry(6, 'payout', -13_500, { payout_method: 'cash', by: { full_name: 'أدمن' } }),
        entry(5, 'adjustment', 5000, { reason: 'تعويض' }),
        entry(4, 'subscription', -10_000, { period_starts_on: '2027-02-26' }),
        entry(3, 'subscription', -10_000, { period_starts_on: '2027-01-31' }),
        // The clocks change at midnight, so this day begins at one.
        entry(2, 'subscription', -10_000, { period_starts_on: '2027-04-30' }),
      ],
    })
    const page = await new QueryClient().fetchInfiniteQuery(walletEntriesQuery(client, 'user-1'))
    const plain = { at: '2026-12-26T12:41:00Z', orderNumber: null, reason: null, method: null, statement: null, period: null, byName: null }
    expect(page.pages[0]).toEqual([
      { ...plain, id: 9, type: 'order_fee', cents: -300, orderNumber: 1042 },
      { ...plain, id: 8, type: 'commission', cents: -84_000, statement: { month: '2026-11-01', rateBps: 1000, salesCents: 840_000 } },
      { ...plain, id: 7, type: 'topup', cents: 10_000, method: 'vodafone_cash' },
      { ...plain, id: 6, type: 'payout', cents: -13_500, method: 'cash', byName: 'أدمن' },
      { ...plain, id: 5, type: 'adjustment', cents: 5000, reason: 'تعويض' },
      { ...plain, id: 4, type: 'subscription', cents: -10_000, period: { from: '2027-02-26', to: '2027-03-25' } },
      { ...plain, id: 3, type: 'subscription', cents: -10_000, period: { from: '2027-01-31', to: '2027-02-27' } },
      { ...plain, id: 2, type: 'subscription', cents: -10_000, period: { from: '2027-04-30', to: '2027-05-29' } },
    ])
    expect(calls[0]).toMatchObject({ path: 'wallet_entries', query: { profile_id: 'eq.user-1', order: 'id.desc', limit: '30' } })
  })

  it('go on after the last one that was read', async () => {
    const { client, calls } = createStubClient(({ query }) => ({
      body: query.id ? [entry(1, 'topup', 100)] : Array.from({ length: 30 }, (_, index) => entry(60 - index, 'topup', 100)),
    }))
    const observer = new InfiniteQueryObserver(new QueryClient(), walletEntriesQuery(client, 'user-1'))
    await observer.refetch()
    const { data, hasNextPage } = await observer.fetchNextPage()
    expect(calls.at(-1)?.query.id).toBe('lt.31')
    expect(data?.pages.map((page) => page.length)).toEqual([30, 1])
    expect(hasNextPage).toBe(false)
  })
})

describe('sending money', () => {
  it('knows where to', async () => {
    const { client, calls } = createStubClient({ body: [{ instapay: 'laffa@instapay', vodafone_cash: null }] })
    await expect(read(topupAccountsQuery(client))).resolves.toEqual({ instapay: 'laffa@instapay', vodafone_cash: null })
    expect(calls[0]?.path).toBe('rpc/topup_accounts')
  })

  it('sends the receipt', async () => {
    const { client, calls } = createStubClient({ body: 'topup-1' })
    await expect(requestTopup(client, { cents: 10_000, method: 'instapay', receiptPath: 'topup_receipt/1.webp' })).resolves.toBe('topup-1')
    expect(calls[0]).toMatchObject({
      path: 'rpc/request_topup', body: { p_amount_cents: 10_000, p_method: 'instapay', p_receipt_path: 'topup_receipt/1.webp' },
    })
  })

  it('shows what waits, and a rejection until the next try', async () => {
    const rejected = topup('b', 'rejected', { rejection_reason: 'المبلغ مش زي الصورة' })
    const seen = { cents: 10_000, method: 'instapay', at: '2026-12-26T12:10:00Z' }
    const latest = createStubClient({ body: [rejected, topup('a', 'pending')] })
    await expect(read(myTopupsQuery(latest.client, 'user-1'))).resolves.toEqual([
      { ...seen, id: 'b', status: 'rejected', reason: 'المبلغ مش زي الصورة' }, { ...seen, id: 'a', status: 'pending', reason: null },
    ])
    expect(latest.calls[0]).toMatchObject({ path: 'topup_requests', query: { profile_id: 'eq.user-1', order: 'created_at.desc' } })
    const old = createStubClient({ body: [topup('c', 'approved'), rejected, topup('a', 'pending')] })
    await expect(read(myTopupsQuery(old.client, 'user-1'))).resolves.toMatchObject([{ id: 'a' }])
  })
})
