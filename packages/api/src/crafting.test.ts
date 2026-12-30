import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import type { LaffaClient } from './client'
import {
  claimService, completeService, craftActionsQuery, craftJobQuery, craftProfileQuery, craftJobsQuery, craftOffersQuery, craftingQuery, pastCraftJobsQuery, quoteService, reportCustomer, setCraftsmanAvailable,
  setSubscriptionRenewal, watchCrafting,
} from './crafting'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-d000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const step = (id: number, to_status: string, actor_id = 'user-1') => ({ id, to_status, actor_id })
const row = (more: object = {}) => ({
  id: ID, number: 1042, status: 'accepted', customer_id: 'c-1', timing: 'now', scheduled_on: null, scheduled_period: null, quote_cents: null, created_at: '2026-12-30T10:00:00Z',
  closed_at: null, trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' },
  history: [step(1, 'pending', 'c-1'), step(2, 'accepted')], ...more,
})
const SUMMARY = {
  id: ID, number: 1042, status: 'accepted', trade: { nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' }, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' }, timing: 'now', on: null,
  period: null, quoteCents: null, createdAt: '2026-12-30T10:00:00Z', closedAt: null, isAssignedByLaffa: false, isCancelledByCustomer: false,
}
const contact = { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3', latitude: 27.44, longitude: 30.81 }
const full = (more: object = {}) => row({ description: 'حنفية بتنقط', quote_note: null, quoted_at: null, contact, photos: [{ photo_path: 'service_photo/1.webp' }], complaints: [], ...more })

describe('receiving requests', () => {
  it('reads the state, and starts and stops', async () => {
    const { client, calls } = createStubClient(({ path }) => ({
      body: path === 'craftsmen' ? { profile_id: 'user-1' } : {
        state: 'ready', has_now_room: true, center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, trades: [],
        subscription: { status: 'trial', ends_at: '2027-02-25T22:00:00+00:00', renews: true, price_cents: 10_000 },
      },
    }))
    await expect(read(craftingQuery(client))).resolves.toMatchObject({ state: 'ready', subscription: { priceCents: 10_000 } })
    await setCraftsmanAvailable(client, 'user-1', true)
    expect(calls[1]).toMatchObject({ method: 'PATCH', path: 'craftsmen', query: { profile_id: 'eq.user-1' }, body: { is_available: true } })
    await setSubscriptionRenewal(client, false)
    expect(calls[2]).toMatchObject({ path: 'rpc/set_subscription_renewal', body: { p_renews: false } })
    // It may be paid at once, so it says which price the craftsman saw.
    await setSubscriptionRenewal(client, true, 10_000)
    expect(calls[3]?.body).toEqual({ p_renews: true, p_price_cents: 10_000 })
  })

  it('reads the offers with their photos, and nothing about the customer', async () => {
    const offer = (request_id: string) => ({
      request_id, trade_id: 3, zone_ar: 'الحمراء', zone_en: 'El Hamra', description: 'حنفية', timing: 'scheduled', scheduled_on: '2026-12-31', scheduled_period: 'morning', created_at: '2026-12-30T10:00:00Z',
    })
    const { client, calls } = createStubClient(({ path }) => ({ body: path === 'service_request_offers' ? [offer('a'), offer('b')] : [{ request_id: 'b', photo_path: 'service_photo/1.webp' }] }))
    await expect(read(craftOffersQuery(client))).resolves.toEqual([
      { requestId: 'a', tradeId: 3, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' }, description: 'حنفية', timing: 'scheduled', on: '2026-12-31', period: 'morning', createdAt: '2026-12-30T10:00:00Z', photos: [] },
      expect.objectContaining({ requestId: 'b', photos: ['service_photo/1.webp'] }),
    ])
    expect(calls[0]?.query.order).toBe('created_at.asc,request_id.asc')
    expect(calls[1]).toMatchObject({ path: 'service_request_photos', query: { request_id: 'in.(a,b)' } })
  })

  it('does not ask for the photos of nothing', async () => {
    const { client, calls } = createStubClient({ body: [] })
    await expect(read(craftOffersQuery(client))).resolves.toEqual([])
    expect(calls).toHaveLength(1)
  })

  it('asks again on its own, also in a pocket', () => {
    const { client } = createStubClient()
    for (const query of [craftingQuery(client), craftOffersQuery(client), craftJobsQuery(client, 'user-1')]) {
      expect(query).toMatchObject({ refetchInterval: 15_000, refetchIntervalInBackground: true })
    }
  })
})

describe('the requests of a craftsman', () => {
  it('has the open ones, the oldest first', async () => {
    const { client, calls } = createStubClient({ body: [row(), row({ history: [step(1, 'pending', 'c-1'), step(2, 'accepted', 'admin')] })] })
    await expect(read(craftJobsQuery(client, 'user-1'))).resolves.toEqual([SUMMARY, { ...SUMMARY, isAssignedByLaffa: true }])
    expect(calls[0]).toMatchObject({ path: 'service_requests', query: { craftsman_id: 'eq.user-1', status: 'in.(accepted,quoted,approved)', order: 'created_at.asc,id.asc' } })
  })

  it('has the others in pages, and knows who called one off', async () => {
    const over = row({ status: 'cancelled', closed_at: '2026-12-30T11:00:00Z' })
    const { client, calls } = createStubClient({ body: [
      { ...over, history: [step(1, 'pending', 'c-1'), step(2, 'accepted'), step(3, 'cancelled', 'c-1')] }, { ...over, history: [step(1, 'pending', 'c-1'), step(2, 'accepted'), step(3, 'cancelled', 'admin')] },
    ] })
    const data = await new QueryClient().fetchInfiniteQuery(pastCraftJobsQuery(client, 'user-1'))
    expect(data.pages[0]?.map(({ isCancelledByCustomer }) => isCancelledByCustomer)).toEqual([true, false])
    expect(calls[0]?.query).toMatchObject({ status: 'in.(completed,rejected_after_quote,cancelled)', order: 'created_at.desc', limit: '30' })
  })

  it('has the customer while it is open', async () => {
    const { client } = createStubClient({ body: [full({ status: 'quoted', quote_cents: 35_000, quote_note: 'تغيير الخلاط', quoted_at: '2026-12-30T10:21:00.123456+00:00' })] })
    await expect(read(craftJobQuery(client, ID, 'user-1'))).resolves.toEqual({
      ...SUMMARY, status: 'quoted', quoteCents: 35_000, description: 'حنفية بتنقط', photos: ['service_photo/1.webp'],
      quote: { cents: 35_000, work: 'تغيير الخلاط', at: '2026-12-30T10:21:00.123456+00:00' },
      contact: { name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: 'قدام الصيدلية', floor: '3', location: { latitude: 27.44, longitude: 30.81 } }, reports: [],
    })
  })

  it('has nobody once it is over, when the database shows nobody', async () => {
    const { client } = createStubClient({ body: [full({ status: 'completed', contact: null, photos: [] })] })
    await expect(read(craftJobQuery(client, ID, 'user-1'))).resolves.toMatchObject({ contact: null, photos: [] })
  })

  it('says that it is gone when somebody took it away', async () => {
    await expect(read(craftJobQuery(createStubClient({ body: [] }).client, ID, 'user-1'))).rejects.toMatchObject({ code: 'request_not_found' })
    const { client, calls } = createStubClient()
    await expect(read(craftJobQuery(client, 'x', 'user-1'))).rejects.toMatchObject({ code: 'request_not_found' })
    expect(calls).toEqual([])
  })

  it('asks again while it is open, or a report waits', () => {
    const { client } = createStubClient()
    const every = (data: object) => (craftJobQuery(client, ID, 'user-1').refetchInterval as (query: object) => unknown)({ state: { data } })
    expect(every({ status: 'quoted', reports: [] })).toBe(15_000)
    expect(every({ status: 'completed', reports: [{ status: 'open' }] })).toBe(30_000)
    expect(every({ status: 'completed', reports: [{ status: 'resolved' }] })).toBe(false)
  })
})

it('reads what customers see of the craftsman', async () => {
  const { client, calls } = createStubClient({ body: { photo_path: 'craftsman_photo/1.webp', rating_avg: 4.9, rating_count: 86, completed_jobs: 128 } })
  await expect(read(craftProfileQuery(client, 'user-1'))).resolves.toEqual({ photoPath: 'craftsman_photo/1.webp', rating: 4.9, ratingCount: 86, jobs: 128 })
  expect(calls[0]).toMatchObject({ path: 'craftsmen', query: { profile_id: 'eq.user-1' } })
})

it('knows whether something can still be said about a customer', async () => {
  const { client, calls } = createStubClient({ body: [{ can_review: false, can_complain: true }] })
  await expect(read(craftActionsQuery(client, ID))).resolves.toEqual({ canReport: true })
  expect(calls[0]).toMatchObject({ path: 'rpc/service_actions', body: { p_id: ID } })
  await expect(read(craftActionsQuery(createStubClient({ body: [] }).client, ID))).resolves.toEqual({ canReport: false })
})

it('takes a request, prices it, finishes it and reports its customer', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await claimService(client, ID)
  await quoteService(client, { id: ID, cents: 35_000, work: 'تغيير', seenAt: null })
  await quoteService(client, { id: ID, cents: 30_000, work: 'تغيير', seenAt: 'then' })
  await completeService(client, ID)
  await reportCustomer(client, { id: ID, kind: 'not_paid', description: 'دفع 200' })
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/claim_service', { p_id: ID }],
    ['rpc/quote_service', { p_id: ID, p_cents: 35_000, p_note: 'تغيير' }],
    ['rpc/quote_service', { p_id: ID, p_cents: 30_000, p_note: 'تغيير', p_quoted_at: 'then' }],
    ['rpc/complete_service', { p_id: ID }],
    ['rpc/open_service_complaint', { p_id: ID, p_kind: 'not_paid', p_description: 'دفع 200', p_photos: [] }],
  ])
})

it('hears of offers in the center, and of the own requests', () => {
  const channel = { on: vi.fn(() => channel), subscribe: vi.fn(() => channel) }
  const client = { channel: vi.fn(() => channel), removeChannel: vi.fn() }
  const stop = watchCrafting(client as unknown as LaffaClient, { userId: 'user-1', centerId: 7 }, () => {})
  expect(channel.on.mock.calls.map((call) => (call as unknown[])[1])).toEqual([
    { event: 'INSERT', schema: 'public', table: 'service_request_offers', filter: 'center_id=eq.7' },
    { event: 'DELETE', schema: 'public', table: 'service_request_offers' },
    { event: '*', schema: 'public', table: 'service_requests', filter: 'craftsman_id=eq.user-1' },
  ])
  stop()
  expect(client.removeChannel).toHaveBeenCalledWith(channel)
})
