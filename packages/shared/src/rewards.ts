import { z } from 'zod'

import type { Database } from './database.types'

export type RewardKind = Database['public']['Enums']['reward_kind']
export const REWARD_KINDS = ['monthly_orders', 'lifetime_orders', 'referral'] as const satisfies readonly RewardKind[]

const kind = z.enum(REWARD_KINDS)
const number = z.number().int()

/** Reads what my_rewards answers: the rules that run now, and how far the customer is. */
export const myRewardsSchema = z.array(
  z
    .object({
      rule_id: number, kind, orders_count: number, reward_cents: number, min_order_cents: number, monthly_limit: number.nullable(), done: number, reached: z.boolean(),
    })
    .transform((rule) => ({
      ruleId: rule.rule_id,
      kind: rule.kind,
      ordersCount: rule.orders_count,
      rewardCents: rule.reward_cents,
      minOrderCents: rule.min_order_cents,
      /** How many friends are rewarded in a month. Null is no limit. */
      monthlyLimit: rule.monthly_limit,
      /** Orders. For a referral, the friends who were rewarded this month. */
      done: rule.done,
      /** Nothing more this month. */
      isReached: rule.reached,
    })),
)
export type MyReward = z.output<typeof myRewardsSchema>[number]

/** Reads what reward_report answers. */
export const rewardReportSchema = z.object({
  rules: z.array(z.object({ rule_id: number, kind, count: number, cents: number }).transform(({ rule_id: ruleId, ...line }) => ({ ruleId, ...line }))),
  top: z.array(
    z.object({ customer_id: z.string(), name: z.string(), cents: number }).transform(({ customer_id: customerId, ...line }) => ({ customerId, ...line })),
  ),
})
export type RewardReport = z.output<typeof rewardReportSchema>

/** What the smallest order that counts brings Laffa, and what a rule about orders costs for each of them. */
export function rewardWorth(
  rule: { ordersCount: number; rewardCents: number; minOrderCents: number },
  { commissionBps, feeCents }: { commissionBps: number; feeCents: number },
) {
  return {
    incomeCents: Math.round((rule.minOrderCents * commissionBps) / 10_000) + feeCents,
    costCents: Math.ceil(rule.rewardCents / rule.ordersCount),
  }
}
