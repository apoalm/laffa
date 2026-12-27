import { expect, it } from 'vitest'

import { myRewardsSchema, rewardReportSchema, rewardWorth } from './rewards'

it('reads the rewards of a customer', () => {
  const row = { rule_id: 1, kind: 'monthly_orders', orders_count: 10, reward_cents: 10_000, min_order_cents: 12_000, monthly_limit: null, done: 7, reached: false }
  expect(myRewardsSchema.parse([row])).toEqual([
    { ruleId: 1, kind: 'monthly_orders', ordersCount: 10, rewardCents: 10_000, minOrderCents: 12_000, monthlyLimit: null, done: 7, isReached: false },
  ])
  expect(myRewardsSchema.parse([])).toEqual([])
  expect(myRewardsSchema.safeParse([{ ...row, kind: 'spin_the_wheel' }]).success).toBe(false)
})

it('reads the report of a month', () => {
  expect(
    rewardReportSchema.parse({ rules: [{ rule_id: 1, kind: 'referral', count: 23, cents: 23_000 }], top: [{ customer_id: 'a', name: 'سارة', cents: 61_000 }] }),
  ).toEqual({ rules: [{ ruleId: 1, kind: 'referral', count: 23, cents: 23_000 }], top: [{ customerId: 'a', name: 'سارة', cents: 61_000 }] })
})

// The example of the architecture: 10% of 120 pounds and a fee of 3 is what the two rules cost at most.
it('says what an order brings and what a rule costs for it', () => {
  const terms = { commissionBps: 1000, feeCents: 300 }
  expect(rewardWorth({ ordersCount: 10, rewardCents: 10_000, minOrderCents: 12_000 }, terms)).toEqual({ incomeCents: 1500, costCents: 1000 })
  expect(rewardWorth({ ordersCount: 100, rewardCents: 50_000, minOrderCents: 12_000 }, terms)).toEqual({ incomeCents: 1500, costCents: 500 })
  expect(rewardWorth({ ordersCount: 3, rewardCents: 1000, minOrderCents: 99 }, terms)).toEqual({ incomeCents: 310, costCents: 334 })
})
