import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { myRewardsQuery, rewardReportQuery, rewardRulesQuery, saveRule } from './rewards'
import { createStubClient } from './stub-client'

const fetch = <T>(options: { queryKey: readonly unknown[] } & T) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(options as never)
const values = {
  kind: 'referral', orders_count: 1, reward_cents: 1000, min_order_cents: 5000, monthly_limit: 10, starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: true,
} as const

it('reads how far a customer is', async () => {
  const { client, calls } = createStubClient({
    body: [{ rule_id: 1, kind: 'monthly_orders', orders_count: 10, reward_cents: 10_000, min_order_cents: 12_000, monthly_limit: null, done: 7, reached: false }],
  })
  await expect(fetch(myRewardsQuery(client, 'user-1'))).resolves.toMatchObject([{ ruleId: 1, done: 7, isReached: false }])
  expect(calls).toMatchObject([{ method: 'GET', path: 'rpc/my_rewards' }])
  // What is in the wallet changes with it.
  expect(myRewardsQuery(client, 'user-1').queryKey).toEqual(['wallet', 'rewards', 'user-1'])
})

it('does not take an answer that it cannot read', async () => {
  const { client } = createStubClient({ body: [{ kind: 'monthly_orders' }] })
  await expect(fetch(myRewardsQuery(client, 'user-1'))).rejects.toMatchObject({ code: 'unknown' })
  await expect(fetch(rewardReportQuery(client, '2026-12'))).rejects.toMatchObject({ code: 'unknown' })
})

it('reads every rule for an admin, in the order of their kinds', async () => {
  const { client, calls } = createStubClient({ body: [{ id: 1, ...values }] })
  await expect(fetch(rewardRulesQuery(client))).resolves.toEqual([{ id: 1, ...values }])
  expect(calls[0]).toMatchObject({ path: 'reward_rules', query: { order: 'kind.asc,id.asc' } })
})

it('reads the report of a month', async () => {
  const { client, calls } = createStubClient({ body: { rules: [], top: [] } })
  await expect(fetch(rewardReportQuery(client, '2026-12'))).resolves.toEqual({ rules: [], top: [] })
  expect(calls[0]).toMatchObject({ method: 'GET', path: 'rpc/reward_report', query: { p_month: '2026-12-01' } })
})

it('adds a rule, or changes one without its kind', async () => {
  const { client, calls } = createStubClient({ body: { id: 7 } })
  await saveRule(client, { values })
  await saveRule(client, { id: 7, values })
  expect(calls).toMatchObject([{ method: 'POST', path: 'reward_rules', body: values }, { method: 'PATCH', path: 'reward_rules', query: { id: 'eq.7' } }])
  // The database refuses to change it, even to the same.
  expect(calls[1]?.body).toEqual({ ...values, kind: undefined })
  expect(calls[1]?.body).not.toHaveProperty('kind')
})

it('is not saved when no row comes back', async () => {
  const { client } = createStubClient({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
  await expect(saveRule(client, { id: 7, values })).rejects.toMatchObject({ code: 'not_allowed' })
})
