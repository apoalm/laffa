import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { createStubClient } from './stub-client'
import { extendSubscription, setCraftsmanTerms, subscriptionCountsQuery, subscriptionQuery, subscriptionsQuery } from './subscriptions'

const ID = '00000000-0000-4000-a000-000000000001'
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const names = (ar: string, en: string) => ({ name_ar: ar, name_en: en })

it('lists a group, fifty at a time', async () => {
  const { client, calls } = createStubClient({ body: [{
    craftsman_id: ID, name: 'محمد', phone: '+201000000007', center_ar: 'القوصية', center_en: 'El Qusiya', trades: [names('سباك', 'Plumber')], status: 'active',
    ends_at: '2027-03-25T22:00:00+00:00', renews: true, balance_cents: 4000,
  }] })
  const query = subscriptionsQuery(client, 'follow')
  const data = await new QueryClient().fetchInfiniteQuery(query)
  expect(data.pages[0]).toEqual([{
    id: ID, name: 'محمد', phone: '+201000000007', center: { nameAr: 'القوصية', nameEn: 'El Qusiya' }, trades: [{ nameAr: 'سباك', nameEn: 'Plumber' }], status: 'active',
    endsAt: '2027-03-25T22:00:00+00:00', renews: true, balanceCents: 4000,
  }])
  expect(calls[0]).toMatchObject({ path: 'rpc/list_subscriptions', body: { p_group: 'follow', p_offset: 0 } })
  const page = Array.from({ length: 50 }, () => ({})) as never
  expect(query.getNextPageParam(page, [page, page], 0, [])).toBe(100)
  expect(query.getNextPageParam([], [], 0, [])).toBeNull()
})

it('counts the groups, and asks again every minute', async () => {
  const { client } = createStubClient({ body: [{ follow: 2, running: 14, free: 6, stopped: 3, unpriced: 4 }] })
  await expect(read(subscriptionCountsQuery(client))).resolves.toEqual({ follow: 2, running: 14, free: 6, stopped: 3, unpriced: 4 })
  expect(subscriptionCountsQuery(client).refetchInterval).toBe(60_000)
})

it.each([
  ['a month that is over', 'active', '2020-01-01T22:00:00+00:00', 10_000, 'expired'],
  ['while there is no price', 'trial', '2020-01-01T22:00:00+00:00', null, 'trial'],
  ['a month that runs', 'active', '2100-01-01T22:00:00+00:00', 10_000, 'active'],
])('says the same as the list: %s', async (_, status, ends_at, subscription_cents, expected) => {
  const { client } = createStubClient(({ path }) => ({
    body: path === 'platform_settings' ? { subscription_cents } : [{
      profile: { full_name: 'محمد', phone: null }, center: { id: 7, ...names('القوصية', 'El Qusiya') }, trades: [], subscription: { status, ends_at, renews: true }, periods: [],
    }],
  }))
  await expect(read(subscriptionQuery(client, ID))).resolves.toMatchObject({ status: expected })
})

it('reads one with its periods, the newest first', async () => {
  const period = (id: number, kind: string, more: object = {}) => ({ id, kind, starts_on: '2027-02-26', ends_on: '2027-03-25', amount_cents: null, by: null, ...more })
  const { client, calls } = createStubClient(({ path }) => ({ body: path === 'platform_settings' ? { subscription_cents: 10_000 } : [{
    profile: { full_name: 'محمد', phone: '+201000000007' }, center: { id: 7, ...names('القوصية', 'El Qusiya') }, trades: [{ trade: { id: 3, ...names('سباك', 'Plumber') } }],
    subscription: { status: 'active', ends_at: '2027-03-25T22:00:00+00:00', renews: false },
    periods: [period(1, 'free'), period(2, 'paid', { amount_cents: 10_000 }), period(3, 'extended', { by: { full_name: 'أدمن' } })],
  }] }))
  await expect(read(subscriptionQuery(client, ID))).resolves.toEqual({
    id: ID, name: 'محمد', phone: '+201000000007', center: { id: 7, nameAr: 'القوصية', nameEn: 'El Qusiya' }, trades: [{ id: 3, nameAr: 'سباك', nameEn: 'Plumber' }],
    status: 'active', endsAt: '2027-03-25T22:00:00+00:00', renews: false,
    periods: [
      { id: 3, kind: 'extended', from: '2027-02-26', to: '2027-03-25', cents: null, byName: 'أدمن' },
      { id: 2, kind: 'paid', from: '2027-02-26', to: '2027-03-25', cents: 10_000, byName: null },
      { id: 1, kind: 'free', from: '2027-02-26', to: '2027-03-25', cents: null, byName: null },
    ],
  })
  expect(calls[0]).toMatchObject({ path: 'craftsmen', query: { profile_id: `eq.${ID}` } })
  await expect(read(subscriptionQuery(createStubClient({ body: [] }).client, ID))).rejects.toMatchObject({ code: 'partner_not_found' })
})

it('extends one, and changes a craftsman', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await extendSubscription(client, ID, '2027-04-25T22:00:00.000Z')
  await setCraftsmanTerms(client, ID, { centerId: 7, tradeIds: [3, 5] })
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/extend_subscription', { p_craftsman_id: ID, p_until: '2027-04-25T22:00:00.000Z' }],
    ['rpc/set_craftsman_terms', { p_profile_id: ID, p_center_id: 7, p_trade_ids: [3, 5] }],
  ])
})
