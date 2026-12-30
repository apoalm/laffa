import { cairoDayStart, cairoLastDayOf, type Database, monthsAfter, type topupSchema } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'

type Enums = Database['public']['Enums']
export type TopupMethod = Enums['topup_method']

/** The key of everything about the wallet of whoever is signed in, and of the wallets that an admin opens. */
export const WALLET_KEY = ['wallet']

/** The database adds up the entries. Below zero, the owner owes Laffa. */
export function balanceQuery(client: LaffaClient, profileId: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'balance', profileId],
    async queryFn(): Promise<number> {
      // A wallet without entries has no row.
      const { data } = await send(client.from('wallet_balances').select('balance_cents').eq('profile_id', profileId).maybeSingle())
      return data?.balance_cents ?? 0
    },
  })
}

export type WalletEntry = {
  id: number
  type: Enums['wallet_entry_type']
  /** Below zero it went out. */
  cents: number
  at: string
  orderNumber: number | null
  /** What an admin wrote. */
  reason: string | null
  /** How the money came or went. */
  method: Enums['payout_method'] | null
  statement: { month: string; rateBps: number; salesCents: number } | null
  /** The first and the last day of the month that a subscription paid for. */
  period: { from: string; to: string } | null
  /** The admin who wrote it. Only other admins read the name. */
  byName: string | null
}

const PAGE_SIZE = 30

/** As private.renew_subscription counts it. */
const monthFrom = (day: string) => ({ from: day, to: cairoLastDayOf(monthsAfter(cairoDayStart(day), 1)) })

/** The newest first. */
export function walletEntriesQuery(client: LaffaClient, profileId: string) {
  return infiniteQueryOptions({
    queryKey: [...WALLET_KEY, 'entries', profileId],
    async queryFn({ pageParam }): Promise<WalletEntry[]> {
      let request = client
        .from('wallet_entries')
        .select(
          `id, type, amount_cents, created_at, reason, payout_method, period_starts_on, order:orders(number), topup:topup_requests(method),
           statement:commission_statements(month, commission_bps, sales_cents), by:profiles!wallet_entries_created_by_fkey(full_name)`,
        )
        .eq('profile_id', profileId)
      if (pageParam !== null) request = request.lt('id', pageParam)
      const { data } = await send(request.order('id', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map((row) => ({
        id: row.id,
        type: row.type,
        cents: row.amount_cents,
        at: row.created_at,
        orderNumber: row.order?.number ?? null,
        reason: row.reason,
        method: row.payout_method ?? row.topup?.method ?? null,
        statement: row.statement && {
          month: row.statement.month, rateBps: row.statement.commission_bps, salesCents: row.statement.sales_cents,
        },
        period: row.period_starts_on ? monthFrom(row.period_starts_on) : null,
        byName: row.by?.full_name ?? null,
      }))
    },
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.id ?? null)),
  })
}

/** Where a partner sends money. Null for an account that Laffa does not have. */
export type TopupAccounts = Record<TopupMethod, string | null>

export function topupAccountsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'accounts'],
    async queryFn(): Promise<TopupAccounts> {
      const { data } = await send(client.rpc('topup_accounts', {}, { get: true }))
      // The generated type says that both always have a value.
      const accounts: TopupAccounts | undefined = data?.[0]
      return { instapay: accounts?.instapay ?? null, vodafone_cash: accounts?.vodafone_cash ?? null }
    },
  })
}

export type Topup = { id: string; cents: number; method: TopupMethod; status: Enums['review_status']; at: string; reason: string | null }

export const TOPUP = 'id, amount_cents, method, status, created_at, rejection_reason'
type TopupRow = Pick<
  Database['public']['Tables']['topup_requests']['Row'], 'id' | 'amount_cents' | 'method' | 'status' | 'created_at' | 'rejection_reason'
>
export const toTopup = (row: TopupRow): Topup => ({
  id: row.id, cents: row.amount_cents, method: row.method, status: row.status, at: row.created_at, reason: row.rejection_reason,
})

/** The transfers that wait for an answer, and the last one if it was rejected. After another try, a rejection is old news. */
export function myTopupsQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'topups', userId],
    async queryFn(): Promise<Topup[]> {
      const { data } = await send(
        client.from('topup_requests').select(TOPUP).eq('profile_id', userId).order('created_at', { ascending: false }).limit(PAGE_SIZE),
      )
      return (data ?? []).map(toTopup).filter(({ status }, index) => status === 'pending' || (status === 'rejected' && index === 0))
    },
    // An admin may answer while the page is open.
    refetchInterval: ({ state }) => (state.data?.some(({ status }) => status === 'pending') ? 60_000 : false),
  })
}

/** The same receipt is one request, so sending it again after a lost answer is safe. */
export async function requestTopup(client: LaffaClient, topup: ReturnType<typeof topupSchema.parse>): Promise<string> {
  const { data } = await send(
    client.rpc('request_topup', { p_amount_cents: topup.cents, p_method: topup.method, p_receipt_path: topup.receiptPath }),
  )
  return data as string
}
