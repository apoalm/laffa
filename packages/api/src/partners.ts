import { AppError, type Named, type PartnerRole, type PartnerTerms } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, supabaseCodeOf } from './client'
import { CHOICE, type Choice, toChoice, toNames } from './names'
import type { SubscriptionStatus } from './subscriptions'

// Admins only: for anybody else RLS finds nothing, and the functions refuse.

export const PARTNER_TABS = ['waiting', 'active', 'rejected', 'suspended'] as const
export type PartnerTab = (typeof PARTNER_TABS)[number]

export type PartnerSummary = {
  id: string
  role: PartnerRole
  name: string
  storeName: string | null
  center: Choice | null
  submittedAt: string
}

const PAGE_SIZE = 30
const MINUTE = 60_000
// A partner has one row, in the table of their role.
const PROFILE = 'profile:profiles!partner_applications_profile_id_fkey!inner'

/** The key of everything about partners. Invalidate it after a decision. */
export const PARTNERS_KEY = ['partners']

/** One page after another, by time and not by number: people move to other tabs while the list is open. */
export function partnersQuery(client: LaffaClient, tab: PartnerTab) {
  const isWaiting = tab === 'waiting'
  return infiniteQueryOptions({
    queryKey: [...PARTNERS_KEY, 'list', tab],
    async queryFn({ pageParam }): Promise<PartnerSummary[]> {
      let request = client
        .from('partner_applications')
        .select(
          `submitted_at, ${PROFILE}(id, role, full_name, store:stores(name, center:centers(${CHOICE})),
           driver:drivers(center:centers(${CHOICE})), craftsman:craftsmen(center:centers(${CHOICE})))`,
        )
        .eq('profile.status', isWaiting ? 'pending' : tab)
        .is('profile.deleted_at', null)
      if (isWaiting) request = request.is('reviewed_at', null)
      if (pageParam) request = isWaiting ? request.gt('submitted_at', pageParam) : request.lt('submitted_at', pageParam)
      const { data } = await send(request.order('submitted_at', { ascending: isWaiting }).limit(PAGE_SIZE))
      return (data ?? []).map(({ submitted_at, profile }) => {
        const center = (profile.store ?? profile.driver ?? profile.craftsman)?.center
        return {
          id: profile.id,
          role: profile.role as PartnerRole,
          name: profile.full_name ?? '',
          storeName: profile.store?.name ?? null,
          center: center ? toChoice(center) : null,
          submittedAt: submitted_at,
        }
      })
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.submittedAt ?? null)),
    // As often as the number of those who wait, so the two agree.
    refetchInterval: isWaiting ? MINUTE : false,
  })
}

export type Partner = Omit<PartnerSummary, 'storeName'> & {
  status: 'pending' | 'active' | 'rejected' | 'suspended'
  /** Of the center. */
  governorate: Named | null
  phone: string | null
  rejectionReason: string | null
  store: {
    id: string
    /** It has chats about prescriptions. */
    takesPrescriptions: boolean
    name: string
    phone: string
    address: string
    section: Choice
    zone: Choice
    /** Null is the default commission. */
    commissionBps: number | null
  } | null
  trades: Choice[]
  freeUntil: string | null
  /** Paths of private photos. A merchant sends none. */
  photos: { front: string; back: string; selfie: string } | null
  /** Path of the photo of a craftsman that customers will see. */
  publicPhoto: string | null
  /** What a craftsman did so far, and until when they receive requests. */
  craftsman: { jobs: number; subscription: { status: SubscriptionStatus; endsAt: string } | null } | null
}

const PLACE = `center:centers(${CHOICE}, governorate:governorates(name_ar, name_en))` as const

async function fetchPartner(client: LaffaClient, id: string): Promise<Partner> {
  const { data: row } = await send(
    client
      .from('profiles')
      .select(
        `id, role, status, full_name, phone,
         application:partner_applications!partner_applications_profile_id_fkey!inner(
           submitted_at, rejection_reason, id_card_front_path, id_card_back_path, selfie_path),
         store:stores(id, name, phone, address, ${PLACE}, section:sections(${CHOICE}, allows_prescription), zone:zones(${CHOICE}),
           terms:store_terms(commission_bps)),
         driver:drivers(free_until, ${PLACE}),
         craftsman:craftsmen(photo_path, completed_jobs, ${PLACE}, trades:craftsman_trades(trade:trades(${CHOICE})),
           subscription:craftsman_subscriptions(ends_at, status))`,
      )
      .eq('id', id)
      .single(),
  ).catch((error: unknown) => {
    const isMissing = error instanceof AppError && supabaseCodeOf(error.cause) === 'PGRST116'
    throw isMissing ? new AppError('partner_not_found', { cause: error }) : error
  })
  const { application, store, driver, craftsman } = row
  const center = (store ?? driver ?? craftsman)?.center
  const { id_card_front_path: front, id_card_back_path: back, selfie_path: selfie } = application
  return {
    id: row.id,
    role: row.role as PartnerRole,
    status: row.status as Partner['status'],
    name: row.full_name ?? '',
    phone: row.phone,
    submittedAt: application.submitted_at,
    rejectionReason: application.rejection_reason,
    center: center ? toChoice(center) : null,
    governorate: center ? toNames(center.governorate) : null,
    store: store && {
      id: store.id,
      takesPrescriptions: store.section.allows_prescription,
      name: store.name,
      phone: store.phone,
      address: store.address,
      section: toChoice(store.section),
      zone: toChoice(store.zone),
      commissionBps: store.terms?.commission_bps ?? null,
    },
    trades: craftsman?.trades.map(({ trade }) => toChoice(trade)) ?? [],
    freeUntil: driver?.free_until ?? craftsman?.subscription?.ends_at ?? null,
    photos: front && back && selfie ? { front, back, selfie } : null,
    publicPhoto: craftsman?.photo_path ?? null,
    craftsman: craftsman && {
      jobs: craftsman.completed_jobs,
      subscription: craftsman.subscription && { status: craftsman.subscription.status, endsAt: craftsman.subscription.ends_at },
    },
  }
}

export function partnerQuery(client: LaffaClient, id: string) {
  return queryOptions({ queryKey: [...PARTNERS_KEY, 'one', id], queryFn: () => fetchPartner(client, id) })
}

/** How many problems customers reported about a craftsman. */
export function complaintsAboutQuery(client: LaffaClient, craftsmanId: string) {
  return queryOptions({
    queryKey: [...PARTNERS_KEY, 'complaints-about', craftsmanId],
    async queryFn(): Promise<number> {
      const { count } = await send(
        client
          .from('complaints')
          .select('id, request:service_requests!inner(craftsman_id)', { count: 'exact', head: true })
          .eq('request.craftsman_id', craftsmanId)
          // Their own reports are about customers.
          .neq('reporter_id', craftsmanId),
      )
      return count ?? 0
    },
  })
}

/** How many wait for a review. It asks again every minute while the page is open. */
export function waitingCountQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...PARTNERS_KEY, 'waiting-count'],
    async queryFn() {
      const { count } = await send(
        client
          .from('partner_applications')
          .select(`${PROFILE}(id)`, { count: 'exact', head: true })
          .is('reviewed_at', null)
          .eq('profile.status', 'pending')
          .is('profile.deleted_at', null),
      )
      return count ?? 0
    },
    refetchInterval: MINUTE,
  })
}

/** `submittedAt` is the time of the application the admin saw, exactly as it came: a Date would cut it short. */
export async function reviewPartner(
  client: LaffaClient,
  decision: { id: string; submittedAt: string; approve: boolean; reason?: string },
): Promise<void> {
  await send(
    client.rpc('review_partner', {
      p_profile_id: decision.id,
      p_submitted_at: decision.submittedAt,
      p_approve: decision.approve,
      p_reason: decision.reason,
    }),
  )
}

/** Sets all the terms at once, so what is missing goes back to its default. */
export async function setPartnerTerms(client: LaffaClient, id: string, terms: PartnerTerms): Promise<void> {
  await send(
    client.rpc('set_partner_terms', {
      p_profile_id: id,
      p_center_id: terms.centerId,
      p_zone_id: terms.zoneId,
      p_commission_bps: terms.commissionBps ?? undefined,
      p_free_until: terms.freeUntil ?? undefined,
    }),
  )
}

export async function setAccountStatus(client: LaffaClient, id: string, status: 'active' | 'suspended'): Promise<void> {
  await send(client.rpc('set_account_status', { p_profile_id: id, p_status: status }))
}
