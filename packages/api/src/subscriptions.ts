import { AppError, type CraftsmanTerms, type Database, type Named, tradeNamesSchema } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { isUuid, type LaffaClient, send } from './client'
import { CHOICE, type Choice, toChoice } from './names'

// The subscriptions of craftsmen, for admins. Paying for one is up to the database.

type Enums = Database['public']['Enums']
export type SubscriptionStatus = Enums['subscription_status']
export const SUBSCRIPTION_GROUPS = ['follow', 'running', 'free', 'stopped'] as const satisfies readonly Enums['subscription_group'][]
export type SubscriptionGroup = (typeof SUBSCRIPTION_GROUPS)[number]

/** The key of everything about subscriptions. */
export const SUBSCRIPTIONS_KEY = ['subscriptions']

type Common = {
  /** Of the craftsman. */
  id: string
  name: string
  phone: string | null
  center: Named
  status: SubscriptionStatus
  /** The first moment after the last day. */
  endsAt: string
  renews: boolean
}

export type SubscriptionSummary = Common & { trades: Named[]; balanceCents: number }

const PAGE_SIZE = 50

/** Those that end first come first, and those that stopped last. Whoever is in "follow" is in another group too. */
export function subscriptionsQuery(client: LaffaClient, group: SubscriptionGroup) {
  return infiniteQueryOptions({
    queryKey: [...SUBSCRIPTIONS_KEY, 'list', group],
    async queryFn({ pageParam }): Promise<SubscriptionSummary[]> {
      const { data } = await send(client.rpc('list_subscriptions', { p_group: group, p_offset: pageParam }))
      return (data ?? []).map((row) => ({
        id: row.craftsman_id,
        name: row.name,
        phone: row.phone,
        center: { nameAr: row.center_ar, nameEn: row.center_en },
        trades: tradeNamesSchema.parse(row.trades),
        status: row.status,
        endsAt: row.ends_at,
        renews: row.renews,
        balanceCents: row.balance_cents,
      }))
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length < PAGE_SIZE ? null : pages.length * PAGE_SIZE),
  })
}

export type SubscriptionCounts = Record<SubscriptionGroup, number> & { /** Free periods that are over or about to end, while there is no price. */ unpriced: number }

export function subscriptionCountsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...SUBSCRIPTIONS_KEY, 'counts'],
    async queryFn(): Promise<SubscriptionCounts> {
      // It only reads, and every page of an admin asks for it.
      const { data } = await send(client.rpc('subscription_counts', undefined, { get: true }))
      return data?.[0] ?? { follow: 0, running: 0, free: 0, stopped: 0, unpriced: 0 }
    },
    refetchInterval: 60_000,
  })
}

export type SubscriptionPeriod = {
  id: number
  kind: Enums['subscription_period_kind']
  /** The first and the last day. */
  from: string
  to: string
  cents: number | null
  /** The admin who gave it. */
  byName: string | null
}

export type Subscription = Common & { center: Choice; trades: Choice[]; /** The newest first. */ periods: SubscriptionPeriod[] }

export function subscriptionQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...SUBSCRIPTIONS_KEY, 'one', id],
    async queryFn(): Promise<Subscription> {
      if (!isUuid(id)) throw new AppError('partner_not_found')
      const readCraftsman = send(
        client
          .from('craftsmen')
          .select(
            `profile:profiles!craftsmen_profile_id_fkey(full_name, phone), center:centers(${CHOICE}), trades:craftsman_trades(trade:trades(${CHOICE})),
             subscription:craftsman_subscriptions(status, ends_at, renews),
             periods:subscription_periods(id, kind, starts_on, ends_on, amount_cents, by:profiles!subscription_periods_created_by_fkey(full_name))`,
          )
          .eq('profile_id', id)
          .maybeSingle(),
      )
      const [{ data: row }, { data: settings }] = await Promise.all([
        readCraftsman, send(client.from('platform_settings').select('subscription_cents').single()),
      ])
      // Somebody under review has none yet.
      if (!row?.subscription) throw new AppError('partner_not_found')
      // As private.subscription_runs: a period that is over has stopped, whatever the job has written so far. Without a price it goes on.
      const isOver = settings.subscription_cents !== null && Date.parse(row.subscription.ends_at) <= Date.now()
      return {
        id,
        name: row.profile.full_name ?? '',
        phone: row.profile.phone,
        center: toChoice(row.center),
        trades: row.trades.map(({ trade }) => toChoice(trade)),
        status: isOver ? 'expired' : row.subscription.status,
        endsAt: row.subscription.ends_at,
        renews: row.subscription.renews,
        periods: row.periods
          .toSorted((a, b) => b.id - a.id)
          .map((period) => ({
            id: period.id, kind: period.kind, from: period.starts_on, to: period.ends_on, cents: period.amount_cents, byName: period.by?.full_name ?? null,
          })),
      }
    },
  })
}

/** Gives a craftsman more time, and no money moves. `until` is the first moment after the last day. date_invalid if that is no more time. */
export async function extendSubscription(client: LaffaClient, id: string, until: string): Promise<void> {
  await send(client.rpc('extend_subscription', { p_craftsman_id: id, p_until: until }))
}

/** The center and the trades of a craftsman, both at once. */
export async function setCraftsmanTerms(client: LaffaClient, id: string, { centerId, tradeIds }: CraftsmanTerms): Promise<void> {
  await send(client.rpc('set_craftsman_terms', { p_profile_id: id, p_center_id: centerId, p_trade_ids: tradeIds }))
}
