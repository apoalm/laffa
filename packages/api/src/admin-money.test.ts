import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import {
  adjustWallet, adminTopupQuery, adminTopupsQuery, lastTopupsQuery, recordPayout, reviewTopup, waitingTopupsQuery, walletOwnerQuery, walletsQuery,
} from './admin-money'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient().fetchQuery(query as never) as Promise<T>
const center = { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }
const profile = (more: object = {}) => ({
  id: 'd', role: 'driver', full_name: 'محمود سيد', phone: '+201000000002', status: 'active', store: null, driver: { center }, craftsman: null, ...more,
})
const topup = (more: object = {}) => ({
  id: ID, amount_cents: 10_000, method: 'instapay', status: 'pending', created_at: '2026-12-26T12:10:00Z', rejection_reason: null,
  receipt_path: 'topup_receipt/1.webp', profile: profile(), ...more,
})
const driver = {
  id: 'd', name: 'محمود سيد', role: 'driver', phone: '+201000000002', status: 'active', center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' },
}

describe('transfers to review', () => {
  it('come with the person, the oldest first', async () => {
    const { client, calls } = createStubClient({
      body: [topup(), topup({ profile: profile({ id: 'm', role: 'merchant', store: { name: 'مشويات التجربة', center }, driver: null }) })],
    })
    await expect(read(adminTopupsQuery(client))).resolves.toMatchObject([
      { id: ID, cents: 10_000, method: 'instapay', status: 'pending', at: '2026-12-26T12:10:00Z', receiptPath: 'topup_receipt/1.webp', person: driver },
      { person: { id: 'm', name: 'مشويات التجربة', role: 'merchant' } },
    ])
    expect(calls[0]).toMatchObject({ path: 'topup_requests', query: { status: 'eq.pending', order: 'created_at.asc,id.asc' } })
  })

  it('are counted', async () => {
    const { client } = createStubClient({ headers: { 'content-range': '*/3' } })
    await expect(read(waitingTopupsQuery(client))).resolves.toBe(3)
  })

  it('open one, or say that there is none', async () => {
    await expect(read(adminTopupQuery(createStubClient({ body: topup() }).client, ID))).resolves.toMatchObject({ id: ID, person: driver })
    await expect(read(adminTopupQuery(createStubClient({ body: null }).client, ID))).rejects.toMatchObject({ code: 'topup_not_found' })
    const { client, calls } = createStubClient()
    await expect(read(adminTopupQuery(client, 'x'))).rejects.toMatchObject({ code: 'topup_not_found' })
    expect(calls).toEqual([])
  })

  it('compare with the others of the same person, whatever became of them', async () => {
    const { client, calls } = createStubClient({ body: [topup({ status: 'approved' })] })
    await expect(read(lastTopupsQuery(client, { profileId: 'd', exceptId: 'x' }))).resolves.toMatchObject([{ cents: 10_000, method: 'instapay' }])
    expect(calls[0]?.query).not.toHaveProperty('status')
    expect(calls[0]?.query).toMatchObject({ profile_id: 'eq.d', id: 'neq.x', order: 'created_at.desc', limit: '5' })
  })

  it('are answered', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await reviewTopup(client, { id: ID, approve: true })
    await reviewTopup(client, { id: ID, approve: false, reason: 'التحويل موصلش' })
    expect(calls.map(({ path, body }) => ({ path, body }))).toEqual([
      { path: 'rpc/review_topup', body: { p_topup_id: ID, p_approve: true } },
      { path: 'rpc/review_topup', body: { p_topup_id: ID, p_approve: false, p_reason: 'التحويل موصلش' } },
    ])
  })
})

describe('wallets', () => {
  const row = (n: number) => ({
    profile_id: `p${n}`, name: `محل ${n}`, role: 'merchant', phone: '+201000000001', center_ar: 'القوصية', center_en: 'El Qusiya', balance_cents: -n,
    last_topup_at: null,
  })

  it('are read fifty at a time', async () => {
    const { client, calls } = createStubClient(({ query }) => ({
      body: query.p_offset === '50' ? [row(51)] : Array.from({ length: 50 }, (_, index) => row(index + 1)),
    }))
    const observer = new InfiniteQueryObserver(new QueryClient(), walletsQuery(client, { side: 'owing', query: 'محل' }))
    const { data: first } = await observer.refetch()
    expect(first?.pages[0]?.[0]).toEqual({
      id: 'p1', name: 'محل 1', role: 'merchant', phone: '+201000000001', center: { nameAr: 'القوصية', nameEn: 'El Qusiya' }, cents: -1, lastTopupAt: null,
    })
    const { data, hasNextPage } = await observer.fetchNextPage()
    expect(data?.pages.map((page) => page.length)).toEqual([50, 1])
    expect(hasNextPage).toBe(false)
    expect(calls[0]).toMatchObject({ method: 'GET', path: 'rpc/list_wallets', query: { p_side: 'owing', p_query: 'محل', p_offset: '0' } })
  })

  it('belong to somebody', async () => {
    const customer = profile({ id: 'c', role: 'customer', full_name: 'منى', driver: null })
    await expect(read(walletOwnerQuery(createStubClient({ body: customer }).client, ID))).resolves.toEqual({
      id: 'c', name: 'منى', role: 'customer', phone: '+201000000002', status: 'active', center: null,
    })
    await expect(read(walletOwnerQuery(createStubClient({ body: null }).client, ID))).rejects.toMatchObject({ code: 'wallet_not_found' })
    await expect(read(walletOwnerQuery(createStubClient().client, 'x'))).rejects.toMatchObject({ code: 'wallet_not_found' })
  })

  it('change under the name of the request', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await recordPayout(client, { requestId: 'r1', profileId: 'd', cents: 31_200, method: 'cash' })
    await adjustWallet(client, { requestId: 'r2', profileId: 'd', cents: -500, reason: 'غلطة' })
    expect(calls.map(({ path, body }) => ({ path, body }))).toEqual([
      { path: 'rpc/record_payout', body: { p_request_id: 'r1', p_profile_id: 'd', p_amount_cents: 31_200, p_method: 'cash' } },
      { path: 'rpc/adjust_wallet', body: { p_request_id: 'r2', p_profile_id: 'd', p_amount_cents: -500, p_reason: 'غلطة' } },
    ])
  })
})
