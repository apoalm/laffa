import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'

import {
  approveServiceQuote, cancelService, craftReviewsQuery, declineServiceQuote, openServiceComplaint, readMyService, readMyServices, requestService, reviewService,
  serviceActionsQuery, townTradesQuery,
} from './services'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-d000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const step = (id: number, from_status: string | null, to_status: string, actor_id = 'c-1') => ({ id, from_status, to_status, actor_id, created_at: `2026-12-30T10:0${id}:00Z` })
const row = (more: object = {}) => ({
  id: ID, number: 1042, status: 'accepted', timing: 'scheduled', scheduled_on: '2026-12-31', scheduled_period: 'afternoon', quote_cents: null, quoted_at: null,
  created_at: '2026-12-30T10:01:00Z', trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' }, ...more,
})
const SUMMARY = {
  kind: 'service', id: ID, number: 1042, status: 'accepted', trade: { nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' }, zone: { nameAr: 'الحمراء', nameEn: 'El Hamra' },
  timing: 'scheduled', on: '2026-12-31', period: 'afternoon', quoteCents: null, createdAt: '2026-12-30T10:01:00Z',
}
const full = (more: object = {}) => row({
  trade_id: 3, center_id: 7, customer_id: 'c-1', description: 'حنفية بتنقط', quote_note: null, craftsman_id: 'm-1', craftsman_name: 'محمد', craftsman_phone: '+201000000007',
  craftsman: { photo_path: 'craftsman_photo/1.webp', rating_avg: 4.9, rating_count: 86, completed_jobs: 128 },
  contact: { address_label: 'البيت', street: 'شارع المدارس', landmark: null, floor: '3' }, photos: [{ photo_path: 'service_photo/1.webp' }],
  history: [step(2, 'pending', 'accepted', 'm-1'), step(1, null, 'pending')], quotes: [], review: null, complaints: [], ...more,
})

describe('asking', () => {
  it('reads the trades that the town has, in the order of the admin', async () => {
    const { client, calls } = createStubClient(({ path }) => ({
      body: path === 'rpc/town_trades' ? [{ trade_id: 5 }, { trade_id: 3 }]
        : [{ id: 3, name_ar: 'سباك', name_en: 'Plumber', icon: 'droplet' }, { id: 4, name_ar: 'نجار', name_en: 'Carpenter', icon: 'hammer' }, { id: 5, name_ar: 'تكييف', name_en: 'AC repair', icon: 'snowflake' }],
    }))
    await expect(read(townTradesQuery(client, 7))).resolves.toEqual([
      { id: 3, nameAr: 'سباك', nameEn: 'Plumber', icon: 'droplet' }, { id: 5, nameAr: 'تكييف', nameEn: 'AC repair', icon: 'snowflake' },
    ])
    expect(calls.find(({ path }) => path === 'rpc/town_trades')?.body).toEqual({ p_center_id: 7 })
    expect(calls.find(({ path }) => path === 'trades')?.query).toMatchObject({ is_active: 'is.true', order: 'position.asc,id.asc' })
  })

  it('sends a request, with a day only if it is for later', async () => {
    const { client, calls } = createStubClient({ body: ID })
    const request = { tradeId: 3, description: 'حنفية بتنقط', photos: ['service_photo/1.webp'], addressId: 'a-1', timing: 'now', day: null, period: null } as const
    await expect(requestService(client, 'try-1', { ...request, photos: [...request.photos] })).resolves.toBe(ID)
    await requestService(client, 'try-1', { ...request, photos: [], timing: 'scheduled', day: '2026-12-31', period: 'morning' })
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/request_service', { p_attempt_id: 'try-1', p_trade_id: 3, p_description: 'حنفية بتنقط', p_photos: ['service_photo/1.webp'], p_address_id: 'a-1', p_timing: 'now' }],
      ['rpc/request_service', { p_attempt_id: 'try-1', p_trade_id: 3, p_description: 'حنفية بتنقط', p_photos: [], p_address_id: 'a-1', p_timing: 'scheduled', p_on: '2026-12-31', p_period: 'morning' }],
    ])
  })
})

describe('following', () => {
  it('has what is open in one list, and what is over in pages', async () => {
    const { client, calls } = createStubClient({ body: [row()] })
    await expect(readMyServices(client, 'c-1')).resolves.toEqual([SUMMARY])
    await readMyServices(client, 'c-1', { before: '2026-12-30T00:00:00Z', limit: 20 })
    expect(calls[0]).toMatchObject({ path: 'service_requests', query: { customer_id: 'eq.c-1', status: 'in.(pending,accepted,quoted,approved)', order: 'created_at.desc' } })
    expect(calls[1]?.query).toMatchObject({ status: 'in.(completed,rejected_after_quote,cancelled)', created_at: 'lt.2026-12-30T00:00:00Z', limit: '20' })
  })

  it('has everything about one', async () => {
    const { client, calls } = createStubClient({ body: [full()] })
    await expect(readMyService(client, ID)).resolves.toEqual({
      ...SUMMARY, tradeId: 3, centerId: 7, description: 'حنفية بتنقط', photos: ['service_photo/1.webp'],
      address: { label: 'البيت', street: 'شارع المدارس', landmark: null, floor: '3' }, quote: null,
      craftsman: { id: 'm-1', name: 'محمد', phone: '+201000000007', photoPath: 'craftsman_photo/1.webp', rating: 4.9, ratingCount: 86, jobs: 128 },
      history: [{ status: 'pending', at: '2026-12-30T10:01:00Z' }, { status: 'accepted', at: '2026-12-30T10:02:00Z' }],
      isCancelledByMe: false, wasReleased: false, review: null, complaints: [],
    })
    expect(calls[0]?.query.id).toBe(`eq.${ID}`)
  })

  it('knows what the price was before', async () => {
    const quoted = { status: 'quoted', quote_cents: 35_000, quote_note: 'تغيير الخلاط', quoted_at: '2026-12-30T10:21:00.123456+00:00' }
    const answer = async (quotes: object[]) => (await readMyService(createStubClient({ body: [full({ ...quoted, quotes })] }).client, ID))?.quote
    // It names the price, so it stays exactly as it came.
    await expect(answer([{ id: 1, quote_cents: 35_000 }])).resolves.toEqual({ cents: 35_000, work: 'تغيير الخلاط', at: '2026-12-30T10:21:00.123456+00:00', beforeCents: null })
    await expect(answer([{ id: 9, quote_cents: 35_000 }, { id: 4, quote_cents: 350_000 }])).resolves.toMatchObject({ beforeCents: 350_000 })
    // Only what they will do has changed.
    await expect(answer([{ id: 9, quote_cents: 35_000 }, { id: 4, quote_cents: 35_000 }])).resolves.toMatchObject({ beforeCents: null })
  })

  it('knows who called it off, and that a craftsman gave it back', async () => {
    const answer = (more: object) => readMyService(createStubClient({ body: [full(more)] }).client, ID)
    const taken = [step(1, null, 'pending'), step(2, 'pending', 'accepted', 'm-1')]
    await expect(answer({ status: 'cancelled', history: [...taken, step(3, 'accepted', 'cancelled')] })).resolves.toMatchObject({ isCancelledByMe: true })
    await expect(answer({ status: 'cancelled', history: [...taken, step(3, 'accepted', 'cancelled', 'admin')] })).resolves.toMatchObject({ isCancelledByMe: false })
    const back = [...taken, step(3, 'accepted', 'pending', 'admin')]
    await expect(answer({ status: 'pending', craftsman_id: null, craftsman_name: null, craftsman_phone: null, craftsman: null, history: back })).resolves.toMatchObject({ wasReleased: true, craftsman: null })
    await expect(answer({ history: [...back, step(4, 'pending', 'accepted', 'm-2')] })).resolves.toMatchObject({ wasReleased: false })
  })

  it('has the rating with its reply, and the newest problem first', async () => {
    const complaint = (id: string, created_at: string) => ({ id, kind: 'overcharged', description: 'x', status: 'open', resolution: null, created_at })
    const { client } = createStubClient({ body: [full({
      review: { stars: 5, comment: 'تمام', reply: 'تسلم' }, complaints: [complaint('one', '2026-12-30T10:00:00Z'), complaint('two', '2026-12-30T11:00:00Z')],
    })] })
    const service = await readMyService(client, ID)
    expect(service?.review).toEqual({ stars: 5, comment: 'تمام', reply: 'تسلم' })
    expect(service?.complaints.map(({ id }) => id)).toEqual(['two', 'one'])
  })

  it('says that there is no such request', async () => {
    await expect(readMyService(createStubClient({ body: [] }).client, ID)).resolves.toBeNull()
  })
})

it('answers a price, calls off, rates and reports', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await cancelService(client, ID)
  await approveServiceQuote(client, ID, 'then')
  await declineServiceQuote(client, ID, 'then')
  await reviewService(client, { id: ID, stars: 5, comment: 'تمام' })
  await openServiceComplaint(client, { id: ID, kind: 'overcharged', description: 'طلب زيادة', photos: [] })
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/cancel_service', { p_id: ID }],
    ['rpc/approve_service_quote', { p_id: ID, p_quoted_at: 'then' }],
    ['rpc/decline_service_quote', { p_id: ID, p_quoted_at: 'then' }],
    ['rpc/review_service', { p_id: ID, p_stars: 5, p_comment: 'تمام' }],
    ['rpc/open_service_complaint', { p_id: ID, p_kind: 'overcharged', p_description: 'طلب زيادة', p_photos: [] }],
  ])
})

it('asks what can still be said', async () => {
  const { client, calls } = createStubClient(({ body }) => ({ body: (body as { p_id: string }).p_id === ID ? [{ can_review: true, can_complain: false }] : [] }))
  await expect(read(serviceActionsQuery(client, ID))).resolves.toEqual({ canReview: true, canComplain: false })
  await expect(read(serviceActionsQuery(client, 'x'))).resolves.toEqual({ canReview: false, canComplain: false })
  expect(calls[0]?.path).toBe('rpc/service_actions')
})

it('reads what others said about a craftsman', async () => {
  const { client, calls } = createStubClient({ body: [{ request_id: 'r', reviewer_name: 'سارة', stars: 5, comment: 'تمام', reply: null, created_at: '2026-12-29T10:00:00Z' }] })
  const data = await new QueryClient().fetchInfiniteQuery(craftReviewsQuery(client, 'm-1'))
  expect(data.pages[0]).toEqual([{ id: 'r', name: 'سارة', stars: 5, comment: 'تمام', reply: null, createdAt: '2026-12-29T10:00:00Z' }])
  expect(calls[0]).toMatchObject({ path: 'craftsman_reviews', query: { craftsman_id: 'eq.m-1', is_hidden: 'is.false', order: 'created_at.desc', limit: '20' } })
})
