import { AppError, type AppRole, type Database, type Named } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { isUuid, type LaffaClient, send } from './client'
import { CHOICE, type Choice, toChoice } from './names'
import { type Topup, TOPUP, toTopup, WALLET_KEY } from './wallet'

// Admins only: for anybody else RLS finds nothing, and the functions refuse.

type Enums = Database['public']['Enums']

/** The key of everything that an admin reads about money. Entries and balances are under WALLET_KEY. */
export const ADMIN_MONEY_KEY = ['admin-money']
const MINUTE = 60_000

/** Whose wallet it is. A store goes by its own name. */
export type WalletOwner = {
  id: string
  name: string
  role: AppRole
  phone: string | null
  status: Enums['account_status']
  /** Customers have none. */
  center: Choice | null
}

const PERSON = `id, role, full_name, phone, status, store:stores(name, center:centers(${CHOICE})),
  driver:drivers(center:centers(${CHOICE})), craftsman:craftsmen(center:centers(${CHOICE}))` as const
type Place = { center: { id: number; name_ar: string; name_en: string } } | null
type PersonRow = Pick<Database['public']['Tables']['profiles']['Row'], 'id' | 'role' | 'full_name' | 'phone' | 'status'> & {
  store: ({ name: string } & NonNullable<Place>) | null
  driver: Place
  craftsman: Place
}

function toOwner(row: PersonRow): WalletOwner {
  const center = (row.store ?? row.driver ?? row.craftsman)?.center
  return {
    id: row.id,
    name: row.store?.name ?? row.full_name ?? '',
    // Nobody without a role has a wallet or sends money.
    role: row.role as AppRole,
    phone: row.phone,
    status: row.status,
    center: center ? toChoice(center) : null,
  }
}

// Transfers

export type AdminTopup = Topup & { receiptPath: string; person: WalletOwner }

const ADMIN_TOPUP = `${TOPUP}, receipt_path, profile:profiles!topup_requests_profile_id_fkey(${PERSON})` as const

/** What waits for an answer, the oldest first. */
export function adminTopupsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'topups'],
    async queryFn(): Promise<AdminTopup[]> {
      const { data } = await send(
        client.from('topup_requests').select(ADMIN_TOPUP).eq('status', 'pending').order('created_at').order('id'),
      )
      return (data ?? []).map((row) => ({ ...toTopup(row), receiptPath: row.receipt_path, person: toOwner(row.profile) }))
    },
    refetchInterval: MINUTE,
  })
}

/** How many wait. As often as the list, so the two agree. */
export function waitingTopupsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'waiting-topups'],
    async queryFn(): Promise<number> {
      const { count } = await send(client.from('topup_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'))
      return count ?? 0
    },
    refetchInterval: MINUTE,
  })
}

export function adminTopupQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'topup', id],
    async queryFn(): Promise<AdminTopup> {
      if (!isUuid(id)) throw new AppError('topup_not_found')
      const { data: row } = await send(client.from('topup_requests').select(ADMIN_TOPUP).eq('id', id).maybeSingle())
      if (!row) throw new AppError('topup_not_found')
      return { ...toTopup(row), receiptPath: row.receipt_path, person: toOwner(row.profile) }
    },
  })
}

/** The last transfers of somebody that arrived, to see whether a photo is sent for the second time. */
export function lastTopupsQuery(client: LaffaClient, { profileId, exceptId }: { profileId: string; exceptId: string }) {
  return queryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'last-topups', profileId, exceptId],
    async queryFn(): Promise<Topup[]> {
      const { data } = await send(
        client
          .from('topup_requests')
          .select(TOPUP)
          .eq('profile_id', profileId)
          .eq('status', 'approved')
          .neq('id', exceptId)
          .order('created_at', { ascending: false })
          .limit(5),
      )
      return (data ?? []).map(toTopup)
    },
  })
}

/** Approving puts the money in the wallet, once. topup_changed if somebody else answered. */
export async function reviewTopup(client: LaffaClient, answer: { id: string; approve: boolean; reason?: string }): Promise<void> {
  await send(client.rpc('review_topup', { p_topup_id: answer.id, p_approve: answer.approve, p_reason: answer.reason }))
}

// Wallets

export const WALLET_SIDES = ['owing', 'credit', 'all'] as const
/** Who owes Laffa, whom Laffa owes, or everybody. */
export type WalletSide = (typeof WALLET_SIDES)[number]

export type WalletSummary = Pick<WalletOwner, 'id' | 'name' | 'role' | 'phone'> & {
  center: Named | null
  cents: number
  lastTopupAt: string | null
}

/** As many as list_wallets answers with. */
const PAGE_SIZE = 50
/** The generated type says that every column has a value. */
type Loose<T> = { [K in keyof T]: T[K] | null }

export function walletsQuery(client: LaffaClient, { side, query }: { side: WalletSide; query: string }) {
  return infiniteQueryOptions({
    queryKey: [...ADMIN_MONEY_KEY, 'wallets', side, query],
    async queryFn({ pageParam }): Promise<WalletSummary[]> {
      const { data } = await send(client.rpc('list_wallets', { p_side: side, p_query: query, p_offset: pageParam }, { get: true }))
      return (data ?? []).map((row) => {
        const { center_ar, center_en, last_topup_at }: Loose<typeof row> = row
        return {
          id: row.profile_id,
          name: row.name,
          role: row.role,
          phone: row.phone,
          center: center_ar && center_en ? { nameAr: center_ar, nameEn: center_en } : null,
          cents: row.balance_cents,
          lastTopupAt: last_topup_at,
        }
      })
    },
    initialPageParam: 0,
    getNextPageParam: (last, _, offset) => (last.length < PAGE_SIZE ? null : offset + PAGE_SIZE),
  })
}

export function walletOwnerQuery(client: LaffaClient, profileId: string) {
  return queryOptions({
    queryKey: [...WALLET_KEY, 'owner', profileId],
    async queryFn(): Promise<WalletOwner> {
      if (!isUuid(profileId)) throw new AppError('wallet_not_found')
      const { data } = await send(client.from('profiles').select(PERSON).eq('id', profileId).maybeSingle())
      if (!data) throw new AppError('wallet_not_found')
      return toOwner(data)
    },
  })
}

/** `requestId` names the entry, so that sending it again after a lost answer writes nothing more. */
type ByHand = { requestId: string; profileId: string }

/** Laffa has already sent the money. Never more than the balance. */
export async function recordPayout(
  client: LaffaClient,
  { requestId, profileId, cents, method }: ByHand & { cents: number; method: Enums['payout_method'] },
): Promise<void> {
  await send(client.rpc('record_payout', { p_request_id: requestId, p_profile_id: profileId, p_amount_cents: cents, p_method: method }))
}

/** Adds, or takes if it is below zero. The owner reads the reason. */
export async function adjustWallet(
  client: LaffaClient,
  { requestId, profileId, cents, reason }: ByHand & { cents: number; reason: string },
): Promise<void> {
  await send(client.rpc('adjust_wallet', { p_request_id: requestId, p_profile_id: profileId, p_amount_cents: cents, p_reason: reason }))
}
