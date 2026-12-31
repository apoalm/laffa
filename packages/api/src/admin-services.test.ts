import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import { adminDoneOrdersQuery, adminOpenOrdersQuery, adminOrderByNumberQuery, adminOrderQuery } from './admin-orders'
import { adminCancelService, assignService, centerCraftsmenQuery, countLateCancels, releaseService } from './admin-services'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-d000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const at = (minute: number) => `2026-12-30T10:${String(minute).padStart(2, '0')}:00Z`
const summary = (more: object = {}) => ({
  id: ID, number: 1042, status: 'pending', timing: 'scheduled', scheduled_on: '2026-12-31', scheduled_period: 'afternoon', quote_cents: null, created_at: at(1),
  trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' }, accepted_at: null, closed_at: null,
  center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' }, offer: { created_at: at(2) }, contact: { customer_name: 'منى أحمد' }, ...more,
})
const change = (id: number, from_status: string | null, to_status: string, actor_id: string, minute: number, craftsman_id: string | null = null) => ({
  id, from_status, to_status, actor_id, craftsman_id, created_at: at(minute), craftsman: craftsman_id && { full_name: craftsman_id === 'm-1' ? 'محمد' : 'سيد' },
})
const full = (more: object = {}) => summary({
  trade_id: 3, customer_id: 'c-1', description: 'حنفية بتنقط', quote_note: null, quoted_at: null, craftsman_id: null, craftsman_name: null, craftsman_phone: null, craftsman: null,
  contact: { customer_name: 'منى أحمد', phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: '3' }, photos: [{ photo_path: 'service_photo/1.webp' }],
  history: [change(1, null, 'pending', 'c-1', 1)], quotes: [], cancel_reason: null, review: null, complaints: [], ...more,
})
const only = (rows: unknown[]) =>
  createStubClient(({ method, path }) => (method === 'HEAD' ? { headers: { 'content-range': '*/2' } } : { body: path === 'service_requests' ? rows : [] }))

describe('the lists', () => {
  it('have the requests among the orders', async () => {
    const { client, calls } = only([summary()])
    const found = [{
      kind: 'service', id: ID, number: 1042, status: 'pending', trade: { nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' }, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
      timing: 'scheduled', on: '2026-12-31', period: 'afternoon', quoteCents: null, createdAt: at(1), customerName: 'منى أحمد', center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' },
      offeredAt: at(2), acceptedAt: null, closedAt: null, isCraftsmanSuspended: false,
    }]
    await expect(read(adminOpenOrdersQuery(client))).resolves.toEqual(found)
    await expect(read(adminOrderByNumberQuery(client, 1042))).resolves.toEqual(found)
    const done = await new QueryClient().fetchInfiniteQuery(adminDoneOrdersQuery(client))
    expect(done.pages).toEqual([found])
    const asked = calls.filter(({ path }) => path === 'service_requests').map(({ query }) => query)
    expect(asked).toMatchObject([{ status: 'in.(pending,accepted,quoted,approved)' }, { number: 'eq.1042' }, { status: 'in.(completed,rejected_after_quote,cancelled)', limit: '30' }])
  })
})

describe('one request', () => {
  const kinds = async (more: object) => {
    const found = await read<{ events: { kind: string; at: string; craftsmanName: string | null; cents: number | null; isByLaffa: boolean; reason: string | null }[] }>(adminOrderQuery(only([full(more)]).client, ID))
    return found.events.map(({ kind, craftsmanName, cents, isByLaffa, reason }) => [kind, craftsmanName, cents, isByLaffa, reason])
  }

  it('has everything, with every price in its place', async () => {
    const row = full({
      status: 'completed', accepted_at: at(5), offer: null, quote_cents: 35_000, quote_note: 'تغيير الخلاط', quoted_at: at(8), craftsman_id: 'm-1', craftsman_name: 'محمد',
      craftsman_phone: '+201000000007', craftsman: { rating_avg: 4.9, rating_count: 86, completed_jobs: 128, profile: { status: 'active' } },
      history: [
        change(6, 'approved', 'completed', 'm-1', 30, 'm-1'), change(5, 'quoted', 'approved', 'c-1', 10, 'm-1'), change(4, 'accepted', 'quoted', 'm-1', 7, 'm-1'),
        change(2, 'pending', 'accepted', 'm-1', 5, 'm-1'), change(1, null, 'pending', 'c-1', 1),
      ],
      quotes: [{ id: 2, quote_cents: 35_000, created_at: at(8) }, { id: 1, quote_cents: 350_000, created_at: at(7) }],
      review: { stars: 5, comment: 'شغله نضيف', reply: null }, complaints: [{ id: 'a', kind: 'delay', created_at: at(31) }, { id: 'b', kind: 'not_paid', created_at: at(32) }],
    })
    await expect(read(adminOrderQuery(only([row]).client, ID))).resolves.toMatchObject({
      kind: 'service', tradeId: 3, customerId: 'c-1', description: 'حنفية بتنقط', photos: ['service_photo/1.webp'], cancelledBefore: 2,
      contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: '3' },
      craftsman: { id: 'm-1', name: 'محمد', phone: '+201000000007', rating: 4.9, ratingCount: 86, jobs: 128 },
      quote: { cents: 35_000, work: 'تغيير الخلاط', at: at(8), before: { cents: 350_000 } }, review: { stars: 5 }, complaints: [{ id: 'b', kind: 'not_paid' }, { id: 'a', kind: 'delay' }],
    })
    const { events } = await read<{ events: { kind: string }[] }>(adminOrderQuery(only([row]).client, ID))
    expect(events.map(({ kind }) => kind)).toEqual(['pending', 'claimed', 'quoted', 'requoted', 'approved', 'completed'])
  })

  it('knows who gave it to whom', async () => {
    const history = [
      change(1, null, 'pending', 'c-1', 1), change(2, 'pending', 'accepted', 'admin', 2, 'm-1'), change(3, 'accepted', 'pending', 'admin', 3, 'm-1'),
      change(4, 'pending', 'accepted', 'm-2', 4, 'm-2'),
    ]
    await expect(kinds({ status: 'accepted', history })).resolves.toEqual([
      ['pending', null, null, false, null], ['assigned', 'محمد', null, false, null], ['released', 'محمد', null, false, null], ['claimed', 'سيد', null, false, null],
    ])
  })

  it('knows who ended it', async () => {
    const end = (to: string, actor: string) => [change(1, null, 'pending', 'c-1', 1), change(2, 'approved', to, actor, 2, 'm-1')]
    const last = async (more: object) => (await kinds(more)).at(-1)
    await expect(last({ history: end('completed', 'admin') })).resolves.toEqual(['completed', 'محمد', null, true, null])
    await expect(last({ history: end('cancelled', 'c-1') })).resolves.toEqual(['cancelledByCustomer', 'محمد', null, false, null])
    await expect(last({ history: end('cancelled', 'admin'), cancel_reason: { reason: 'مبيردش' } })).resolves.toEqual(['cancelledByLaffa', 'محمد', null, false, 'مبيردش'])
    await expect(last({ history: end('rejected_after_quote', 'c-1') })).resolves.toEqual(['declined', 'محمد', null, false, null])
  })

  it('counts what the customer called off late, and not what Laffa did', async () => {
    const { client, calls } = only([])
    await expect(countLateCancels(client, 'c-1', at(1))).resolves.toBe(2)
    expect(calls[0]).toMatchObject({
      method: 'HEAD', path: 'service_requests', query: { customer_id: 'eq.c-1', status: 'eq.cancelled', cancelled_from: 'eq.accepted', reason: 'is.null', created_at: `lt.${at(1)}` },
    })
  })

  it('is asked for again until it is over', () => {
    const interval = adminOrderQuery(createStubClient().client, ID).refetchInterval as unknown as (query: unknown) => unknown
    expect(['pending', 'approved', 'completed', 'cancelled'].map((status) => interval({ state: { data: { kind: 'service', status } } }))).toEqual([15_000, 15_000, false, false])
  })
})

describe('stepping in', () => {
  const wanted = { id: ID, center: { id: 7, nameAr: 'أ', nameEn: 'A' }, tradeId: 3, on: '2026-12-31', period: 'afternoon' as const }
  const JOBS: Record<string, object[]> = {
    busyNow: [{ timing: 'now', scheduled_on: null, scheduled_period: null }], elsewhere: [{ timing: 'scheduled', scheduled_on: '2026-12-31', scheduled_period: 'afternoon' }],
    free: [{ timing: 'scheduled', scheduled_on: '2026-12-31', scheduled_period: 'evening' }],
  }
  const craftsman = (id: string, is_available: boolean, subscription: object | null = { status: 'active', ends_at: '2099-01-01T00:00:00Z' }) => ({
    is_available, profile: { id, full_name: id, phone: '+2010' }, trades: [{ trade_id: 3 }], subscription, jobs: JOBS[id] ?? [],
  })
  const answer = (subscription_cents: number | null) => createStubClient(({ path }) => {
    if (path === 'platform_settings') return { body: { subscription_cents } }
    // What they have to do goes with them to another town, so it is read with them.
    if (path !== 'craftsmen') return { status: 500, body: {} }
    return { body: [
      craftsman('off', false), craftsman('busyNow', true), craftsman('free', true), craftsman('elsewhere', true), craftsman('expired', true, { status: 'expired', ends_at: '2026-01-01T00:00:00Z' }),
      craftsman('over', true, { status: 'trial', ends_at: '2026-01-01T00:00:00Z' }), craftsman('none', true, null),
    ] }
  })

  it('knows who can take a request, the free ones first', async () => {
    const { client, calls } = answer(10_000)
    const found = await read<{ id: string; hasNow: boolean; hasVisits: boolean }[]>(centerCraftsmenQuery(client, wanted))
    // The first one has a visit in the evening of that day, and is free in the afternoon.
    expect(found.map(({ id, hasNow, hasVisits }) => [id, hasNow, hasVisits])).toEqual([['free', false, true], ['busyNow', true, false], ['off', false, false]])
    expect(calls.find(({ path }) => path === 'craftsmen')?.query).toMatchObject({ center_id: 'eq.7', 'trades.trade_id': 'eq.3', 'profile.status': 'eq.active', 'profile.deleted_at': 'is.null', 'jobs.status': 'in.(accepted,quoted,approved)' })
  })

  it('as long as there is no price, a free period that is over still counts', async () => {
    const found = await read<{ id: string }[]>(centerCraftsmenQuery(answer(null).client, wanted))
    expect(found.map(({ id }) => id)).toEqual(['free', 'over', 'busyNow', 'off'])
  })

  it('sends what the admin saw along', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await assignService(client, { id: ID, craftsmanId: 'm-2', fromCraftsmanId: null })
    await assignService(client, { id: ID, craftsmanId: 'm-2', fromCraftsmanId: 'm-1' })
    await releaseService(client, ID, 'm-1')
    await adminCancelService(client, { id: ID, reason: 'مبيردش', fromStatus: 'accepted', fromCraftsmanId: 'm-1' })
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/assign_service', { p_id: ID, p_craftsman_id: 'm-2' }], ['rpc/assign_service', { p_id: ID, p_craftsman_id: 'm-2', p_from_craftsman_id: 'm-1' }],
      ['rpc/release_service', { p_id: ID, p_from_craftsman_id: 'm-1' }],
      ['rpc/admin_cancel_service', { p_id: ID, p_reason: 'مبيردش', p_from_status: 'accepted', p_from_craftsman_id: 'm-1' }],
    ])
  })
})
