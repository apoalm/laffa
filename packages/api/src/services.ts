import type { CraftReportValues, Database, DayPeriod, Named, ServiceComplaintValues, ServiceRequestValues, ServiceStatus, ServiceTiming } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import { MY_ORDERS_KEY, type MyComplaint } from './my-orders'
import { CHOICE, type Choice, toChoice } from './names'
import { SHOP_KEY, type StoreReview } from './shop'

// A request for a craftsman, as its customer sees it.

type Tables = Database['public']['Tables']
type RequestRow = Tables['service_requests']['Row']

/** A trade as it was called when somebody asked. The icon is null once admins hide the trade. */
export type RequestedTrade = Named & { icon: string | null }

/** What every request says about itself, whoever reads it. */
export type ServiceBase = {
  id: string
  number: number
  status: ServiceStatus
  trade: RequestedTrade
  zone: Named
  timing: ServiceTiming
  /** The day and the part of it, for a request that is not for now. */
  on: string | null
  period: DayPeriod | null
  quoteCents: number | null
  createdAt: string
}

export const SERVICE_BASE = `id, number, status, timing, scheduled_on, scheduled_period, quote_cents, created_at, trade_name_ar, trade_name_en, zone_name_ar, zone_name_en,
  trade:trades!service_requests_trade_id_fkey(icon)` as const
export type ServiceBaseRow = Pick<
  RequestRow,
  | 'id' | 'number' | 'status' | 'timing' | 'scheduled_on' | 'scheduled_period' | 'quote_cents' | 'created_at' | 'trade_name_ar' | 'trade_name_en' | 'zone_name_ar'
  | 'zone_name_en'
> & { trade: { icon: string } | null }

export const toServiceBase = (row: ServiceBaseRow): ServiceBase => ({
  id: row.id,
  number: row.number,
  status: row.status,
  trade: { nameAr: row.trade_name_ar, nameEn: row.trade_name_en, icon: row.trade?.icon ?? null },
  zone: { nameAr: row.zone_name_ar, nameEn: row.zone_name_en },
  timing: row.timing,
  on: row.scheduled_on,
  period: row.scheduled_period,
  quoteCents: row.quote_cents,
  createdAt: row.created_at,
})

export const OPEN_SERVICE = ['pending', 'accepted', 'quoted', 'approved'] as const satisfies readonly ServiceStatus[]
export const OVER_SERVICE = ['completed', 'rejected_after_quote', 'cancelled'] as const satisfies readonly ServiceStatus[]
/** Whether something is still going to happen with it. */
export const isServiceOpen = (status: ServiceStatus) => (OPEN_SERVICE as readonly ServiceStatus[]).includes(status)

// Asking

export type TownTrade = Choice & { icon: string }

/** The trades that somebody in this town offers, in the order of the admin. Guests read it too. */
export function townTradesQuery(client: LaffaClient, centerId: number) {
  return queryOptions({
    queryKey: [...SHOP_KEY, 'trades', centerId],
    staleTime: 60_000,
    async queryFn(): Promise<TownTrade[]> {
      const [offered, trades] = await Promise.all([
        send(client.rpc('town_trades', { p_center_id: centerId })),
        // An admin reads the hidden ones as well.
        send(client.from('trades').select(`${CHOICE}, icon`).is('is_active', true).order('position').order('id')),
      ])
      const ids = new Set(offered.data?.map(({ trade_id }) => trade_id))
      return (trades.data ?? []).filter(({ id }) => ids.has(id)).map((row) => ({ ...toChoice(row), icon: row.icon }))
    },
  })
}

/** `attemptId` names the request before it is sent. After a lost answer, sending it again finds the same one. Returns the id. */
export async function requestService(client: LaffaClient, attemptId: string, request: ServiceRequestValues): Promise<string> {
  const { data } = await send(
    client.rpc('request_service', {
      p_attempt_id: attemptId,
      p_trade_id: request.tradeId,
      p_description: request.description,
      p_photos: request.photos,
      p_address_id: request.addressId,
      p_timing: request.timing,
      p_on: request.day ?? undefined,
      p_period: request.period ?? undefined,
    }),
  )
  return data as string
}

// Following

export type MyServiceSummary = ServiceBase & { kind: 'service' }

export type MyService = MyServiceSummary & {
  tradeId: number
  centerId: number
  description: string
  /** The paths of the photos, which are private. */
  photos: string[]
  address: { label: string; street: string; landmark: string | null; floor: string | null } | null
  /** `at` names the price, exactly as it came: a Date would cut it short. */
  quote: { cents: number; work: string; at: string; /** What it was before the craftsman changed it. */ beforeCents: number | null } | null
  craftsman: {
    id: string
    name: string
    /** Wiped if there was no job in the end. */
    phone: string | null
    photoPath: string | null
    /** Null until somebody rated them. */
    rating: number | null
    ratingCount: number
    jobs: number
  } | null
  /** The oldest first. */
  history: { status: ServiceStatus; at: string }[]
  isCancelledByMe: boolean
  /** The craftsman who accepted could not come, and nobody else has accepted yet. */
  wasReleased: boolean
  review: { stars: number; comment: string | null; reply: string | null } | null
  /** The newest first. */
  complaints: MyComplaint[]
}

type Page = { before: string | null; limit: number }

/** The newest first. A page has those before a time, and only those that are over. */
export async function readMyServices(client: LaffaClient, userId: string, page?: Page): Promise<MyServiceSummary[]> {
  let request = client.from('service_requests').select(SERVICE_BASE).eq('customer_id', userId).in('status', page ? OVER_SERVICE : OPEN_SERVICE)
  if (page?.before) request = request.lt('created_at', page.before)
  const sorted = request.order('created_at', { ascending: false })
  const { data } = await send(page ? sorted.limit(page.limit) : sorted)
  return (data ?? []).map((row) => ({ kind: 'service', ...toServiceBase(row) }))
}

/** Null if there is no such request for whoever asks. */
export async function readMyService(client: LaffaClient, id: string): Promise<MyService | null> {
  const { data: row } = await send(
    client
      .from('service_requests')
      .select(
        `${SERVICE_BASE}, trade_id, center_id, customer_id, description, quote_note, quoted_at, craftsman_id, craftsman_name, craftsman_phone,
         craftsman:craftsmen!service_requests_craftsman_id_fkey(photo_path, rating_avg, rating_count, completed_jobs),
         contact:service_request_contacts(address_label, street, landmark, floor), photos:service_request_photos(photo_path),
         history:service_request_status_history(id, from_status, to_status, actor_id, created_at), quotes:service_quotes(id, quote_cents),
         review:craftsman_reviews(stars, comment, reply), complaints(id, kind, description, status, resolution, created_at)`,
      )
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  const { contact, craftsman } = row
  const history = row.history.toSorted((a, b) => a.id - b.id)
  const before = row.quotes.toSorted((a, b) => b.id - a.id)[1]?.quote_cents ?? null
  return {
    kind: 'service',
    ...toServiceBase(row),
    tradeId: row.trade_id,
    centerId: row.center_id,
    description: row.description,
    photos: row.photos.map((photo) => photo.photo_path),
    address: contact && { label: contact.address_label, street: contact.street, landmark: contact.landmark, floor: contact.floor },
    quote:
      row.quote_cents === null || row.quoted_at === null
        ? null
        : { cents: row.quote_cents, work: row.quote_note ?? '', at: row.quoted_at, beforeCents: before === row.quote_cents ? null : before },
    craftsman:
      row.craftsman_id === null
        ? null
        : {
            id: row.craftsman_id,
            name: row.craftsman_name ?? '',
            phone: row.craftsman_phone,
            photoPath: craftsman?.photo_path ?? null,
            rating: craftsman?.rating_avg ?? null,
            ratingCount: craftsman?.rating_count ?? 0,
            jobs: craftsman?.completed_jobs ?? 0,
          },
    history: history.map((one) => ({ status: one.to_status, at: one.created_at })),
    isCancelledByMe: history.some((one) => one.to_status === 'cancelled' && one.actor_id === row.customer_id),
    wasReleased: row.status === 'pending' && history.at(-1)?.from_status === 'accepted',
    review: row.review,
    complaints: row.complaints
      .toSorted((a, b) => b.created_at.localeCompare(a.created_at))
      .map(({ id: complaintId, kind, description, status, resolution }) => ({ id: complaintId, kind, description, status, answer: resolution })),
  }
}

/** Only until there is a price. After that it is request_changed. */
export async function cancelService(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('cancel_service', { p_id: id }))
}

/** `quotedAt` is the price that the customer saw. If the craftsman changed it since, it is service_quote_changed. */
export async function approveServiceQuote(client: LaffaClient, id: string, quotedAt: string): Promise<void> {
  await send(client.rpc('approve_service_quote', { p_id: id, p_quoted_at: quotedAt }))
}

export async function declineServiceQuote(client: LaffaClient, id: string, quotedAt: string): Promise<void> {
  await send(client.rpc('decline_service_quote', { p_id: id, p_quoted_at: quotedAt }))
}

// Afterwards

/** Once for a request. The second time is already_reviewed. */
export async function reviewService(client: LaffaClient, { id, stars, comment }: { id: string; stars: number; comment: string }): Promise<void> {
  await send(client.rpc('review_service', { p_id: id, p_stars: stars, p_comment: comment }))
}

type Report = ServiceComplaintValues | (CraftReportValues & { photos: string[] })

/** By the customer or by the craftsman, each one at a time. The other one does not read it. */
export async function openServiceComplaint(client: LaffaClient, { id, kind, description, photos }: Report & { id: string }): Promise<void> {
  await send(client.rpc('open_service_complaint', { p_id: id, p_kind: kind, p_description: description, p_photos: photos }))
}

/** What can still be said about a request, by its customer or its craftsman. The times are settings that they do not read. */
export function serviceActionsQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'service-actions', id],
    async queryFn(): Promise<{ canReview: boolean; canComplain: boolean }> {
      const { data } = await send(client.rpc('service_actions', { p_id: id }))
      const actions = data?.[0]
      return { canReview: actions?.can_review ?? false, canComplain: actions?.can_complain ?? false }
    },
  })
}

const REVIEWS = 20

/** What others said about a craftsman, the newest first. Only customers whose request they took find any. */
export function craftReviewsQuery(client: LaffaClient, craftsmanId: string) {
  return infiniteQueryOptions({
    queryKey: [...MY_ORDERS_KEY, 'craft-reviews', craftsmanId],
    async queryFn({ pageParam }): Promise<StoreReview[]> {
      let request = client
        .from('craftsman_reviews')
        .select('request_id, reviewer_name, stars, comment, reply, created_at')
        .eq('craftsman_id', craftsmanId)
        .is('is_hidden', false)
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(REVIEWS))
      return (data ?? []).map((row) => ({
        id: row.request_id, name: row.reviewer_name, stars: row.stars, comment: row.comment, reply: row.reply, createdAt: row.created_at,
      }))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < REVIEWS ? null : (last.at(-1)?.createdAt ?? null)),
  })
}
