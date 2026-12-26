import { AppError, type Database, type MyReward, myRewardsSchema, type RewardReport, rewardReportSchema, type rewardRuleSchema } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, sendOne } from './client'
import { WALLET_KEY } from './wallet'

export type RewardRule = Omit<Database['public']['Tables']['reward_rules']['Row'], 'created_at' | 'updated_at'>

export const REWARDS_KEY = ['rewards']

/** The rules that run now, and how far the customer who is signed in is. */
export function myRewardsQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'rewards', userId],
    async queryFn(): Promise<MyReward[]> {
      const { data } = await send(client.rpc('my_rewards', {}, { get: true }))
      const rewards = myRewardsSchema.safeParse(data)
      if (!rewards.success) throw new AppError('unknown', { cause: rewards.error })
      return rewards.data
    },
  })
}

/** Every rule for an admin. The database sorts kinds in the order that it lists them in. */
export function rewardRulesQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...REWARDS_KEY, 'rules'],
    async queryFn(): Promise<RewardRule[]> {
      const { data } = await send(
        client
          .from('reward_rules')
          .select('id, kind, orders_count, reward_cents, min_order_cents, monthly_limit, starts_at, ends_at, is_active')
          .order('kind')
          .order('id'),
      )
      return data ?? []
    },
  })
}

/** What was paid in a month of Cairo, such as "2026-12". Admins only. */
export function rewardReportQuery(client: LaffaClient, month: string) {
  return queryOptions({
    queryKey: [...REWARDS_KEY, 'report', month],
    async queryFn(): Promise<RewardReport> {
      const { data } = await send(client.rpc('reward_report', { p_month: `${month}-01` }, { get: true }))
      const report = rewardReportSchema.safeParse(data)
      if (!report.success) throw new AppError('unknown', { cause: report.error })
      return report.data
    },
  })
}

/** Without an id the rule is new. A rule stays of its kind. */
export async function saveRule(client: LaffaClient, { id, values }: { id?: number; values: ReturnType<typeof rewardRuleSchema.parse> }): Promise<void> {
  const { kind, ...columns } = values
  const table = client.from('reward_rules')
  await sendOne((id === undefined ? table.insert({ kind, ...columns }) : table.update(columns).eq('id', id)).select('id').single())
}
