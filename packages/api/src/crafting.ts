import { AppError, type Crafting, craftingSchema, type CraftReportValues, type Database, type DayPeriod, type Named, type ServiceStatus, type ServiceTiming } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { isUuid, type LaffaClient, send, sendOne } from './client'
import type { DriverReport } from './driving'
import { isServiceOpen, openServiceComplaint, OVER_SERVICE, SERVICE_BASE, type ServiceBase, type ServiceBaseRow, toServiceBase } from './services'

// What a craftsman sees and does.

/** A request that waits for a craftsman. There is nothing about the customer in it but the area. */
export type CraftOffer = {
  requestId: string
  tradeId: number
  zone: Named
  description: string
  photos: string[]
  timing: ServiceTiming
  on: string | null
  period: DayPeriod | null
  createdAt: string
}

export type CraftJobSummary = ServiceBase & {
  closedAt: string | null
  /** An admin gave it to them. They did not take it themselves. */
  isAssignedByLaffa: boolean
  /** Otherwise Laffa called it off. */
  isCancelledByCustomer: boolean
}

export type CraftReport = DriverReport & { kind: Database['public']['Enums']['complaint_kind'] }

export type CraftJob = CraftJobSummary & {
  description: string
  /** Only while the request is open, like the contact. */
  photos: string[]
  /** `at` names the price, exactly as it came: a Date would cut it short. */
  quote: { cents: number; work: string; at: string } | null
  contact: {
    name: string
    phone: string
    street: string
    landmark: string | null
    floor: string | null
    location: { latitude: number; longitude: number } | null
  } | null
  /** The newest first. */
  reports: CraftReport[]
}

/** The key of everything about the requests of a craftsman. */
export const CRAFTING_KEY = ['crafting']

/** Realtime may lose its connection without noticing, and a phone in a pocket must hear a request all the same. */
const ALWAYS = { refetchInterval: 15_000, refetchIntervalInBackground: true } as const

export function craftingQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'state'],
    async queryFn(): Promise<Crafting> {
      const { data } = await send(client.rpc('my_crafting'))
      return craftingSchema.parse(data)
    },
    ...ALWAYS,
  })
}

/** What customers see of the craftsman, apart from the name. */
export function craftProfileQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'profile', userId],
    async queryFn(): Promise<{ photoPath: string | null; rating: number | null; ratingCount: number; jobs: number }> {
      const { data } = await send(client.from('craftsmen').select('photo_path, rating_avg, rating_count, completed_jobs').eq('profile_id', userId).single())
      if (!data) throw new AppError('unknown')
      return { photoPath: data.photo_path, rating: data.rating_avg, ratingCount: data.rating_count, jobs: data.completed_jobs }
    },
  })
}

/** Says whether the craftsman wants requests. Those that they have stay with them. */
export async function setCraftsmanAvailable(client: LaffaClient, userId: string, isAvailable: boolean): Promise<void> {
  await sendOne(client.from('craftsmen').update({ is_available: isAvailable }).eq('profile_id', userId).select('profile_id').single())
}

/**
 * Turning it on while the subscription is stopped pays for a month at once, if the wallet has the price. `priceCents` is what the
 * craftsman saw: price_changed if it is another one by now.
 */
export async function setSubscriptionRenewal(client: LaffaClient, renews: boolean, priceCents?: number | null): Promise<void> {
  await send(client.rpc('set_subscription_renewal', { p_renews: renews, p_price_cents: priceCents ?? undefined }))
}

/** The requests that the craftsman may take now, the oldest first. RLS leaves it empty for somebody who may take none. */
export function craftOffersQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'offers'],
    async queryFn(): Promise<CraftOffer[]> {
      const { data } = await send(
        client
          .from('service_request_offers')
          .select('request_id, trade_id, zone_ar, zone_en, description, timing, scheduled_on, scheduled_period, created_at')
          .order('created_at')
          .order('request_id'),
      )
      if (!data?.length) return []
      // The photos hang on the request, which nobody reads before they have it.
      const photos = await send(client.from('service_request_photos').select('request_id, photo_path').in('request_id', data.map((row) => row.request_id)))
      return data.map((row) => ({
        requestId: row.request_id,
        tradeId: row.trade_id,
        zone: { nameAr: row.zone_ar, nameEn: row.zone_en },
        description: row.description,
        photos: (photos.data ?? []).filter((photo) => photo.request_id === row.request_id).map((photo) => photo.photo_path),
        timing: row.timing,
        on: row.scheduled_on,
        period: row.scheduled_period,
        createdAt: row.created_at,
      }))
    },
    ...ALWAYS,
  })
}

const SUMMARY = `${SERVICE_BASE}, customer_id, closed_at, history:service_request_status_history(id, to_status, actor_id)` as const
type SummaryRow = ServiceBaseRow & {
  customer_id: string
  closed_at: string | null
  history: { id: number; to_status: ServiceStatus; actor_id: string | null }[]
}

function toSummary(row: SummaryRow, userId: string): CraftJobSummary {
  const last = (status: ServiceStatus) => row.history.filter((one) => one.to_status === status).toSorted((a, b) => a.id - b.id).at(-1)
  const given = last('accepted')
  return {
    ...toServiceBase(row),
    closedAt: row.closed_at,
    isAssignedByLaffa: given !== undefined && given.actor_id !== userId,
    isCancelledByCustomer: last('cancelled')?.actor_id === row.customer_id,
  }
}

/** What is with the craftsman, the oldest first. */
export function craftJobsQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'jobs', userId],
    async queryFn(): Promise<CraftJobSummary[]> {
      const { data } = await send(
        client.from('service_requests').select(SUMMARY).eq('craftsman_id', userId).in('status', ['accepted', 'quoted', 'approved']).order('created_at').order('id'),
      )
      return (data ?? []).map((row) => toSummary(row, userId))
    },
    ...ALWAYS,
  })
}

const PAGE_SIZE = 30

/** The requests that are over, the newest first. */
export function pastCraftJobsQuery(client: LaffaClient, userId: string) {
  return infiniteQueryOptions({
    queryKey: [...CRAFTING_KEY, 'past', userId],
    async queryFn({ pageParam }): Promise<CraftJobSummary[]> {
      let request = client.from('service_requests').select(SUMMARY).eq('craftsman_id', userId).in('status', OVER_SERVICE)
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map((row) => toSummary(row, userId))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** Null once it is not with the craftsman. It is no error, which would leave the customer in the data that was read before. */
export function craftJobQuery(client: LaffaClient, id: string, userId: string) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'one', id],
    async queryFn(): Promise<CraftJob | null> {
      if (!isUuid(id)) return null
      const { data: row } = await send(
        client
          .from('service_requests')
          .select(
            `${SUMMARY}, description, quote_note, quoted_at, photos:service_request_photos(photo_path),
             contact:service_request_contacts(customer_name, phone, street, landmark, floor, latitude, longitude),
             complaints(id, kind, description, status, resolution, created_at)`,
          )
          .eq('id', id)
          .eq('craftsman_id', userId)
          .maybeSingle(),
      )
      if (!row) return null
      const { contact } = row
      return {
        ...toSummary(row, userId),
        description: row.description,
        photos: row.photos.map((photo) => photo.photo_path),
        quote: row.quote_cents === null || row.quoted_at === null ? null : { cents: row.quote_cents, work: row.quote_note ?? '', at: row.quoted_at },
        contact: contact && {
          name: contact.customer_name,
          phone: contact.phone,
          street: contact.street,
          landmark: contact.landmark,
          floor: contact.floor,
          location: contact.latitude === null || contact.longitude === null ? null : { latitude: contact.latitude, longitude: contact.longitude },
        },
        reports: row.complaints
          .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .map(({ id: reportId, kind, description, status, resolution }) => ({ id: reportId, kind, description, status, answer: resolution })),
      }
    },
    // A request that an admin takes away is not in what Realtime tells, and neither is the answer to a report.
    refetchInterval({ state: { data } }) {
      if (!data) return false
      if (isServiceOpen(data.status)) return ALWAYS.refetchInterval
      return data.reports.some((report) => report.status === 'open') ? 30_000 : false
    },
  })
}

/** Whether the craftsman can still report the customer of a request that is over. The time is a setting that they do not read. */
export function craftActionsQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...CRAFTING_KEY, 'actions', id],
    async queryFn(): Promise<{ canReport: boolean }> {
      const { data } = await send(client.rpc('service_actions', { p_id: id }))
      return { canReport: data?.[0]?.can_complain ?? false }
    },
  })
}

/** Takes a request. request_taken if somebody was faster. */
export async function claimService(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('claim_service', { p_id: id }))
}

/** `seenAt` is the price that this one changes, null for the first one. service_quote_changed if there is a newer one. */
export async function quoteService(client: LaffaClient, { id, cents, work, seenAt }: { id: string; cents: number; work: string; seenAt: string | null }): Promise<void> {
  await send(client.rpc('quote_service', { p_id: id, p_cents: cents, p_note: work, p_quoted_at: seenAt ?? undefined }))
}

/** The job is done, and the customer pays in cash. An admin may say it for the craftsman. */
export async function completeService(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('complete_service', { p_id: id }))
}

/** A craftsman says what went wrong with a customer. */
export const reportCustomer = (client: LaffaClient, report: CraftReportValues & { id: string }): Promise<void> =>
  openServiceComplaint(client, { ...report, photos: [] })

let watchers = 0

/**
 * Calls back when a request can be taken or is gone, when one of the craftsman changes, and each time the connection
 * is there again, for what came in the meantime. It only says that there is something to read. A request that an
 * admin takes away is not among them, since the craftsman may not see it any more. Returns what ends it.
 */
export function watchCrafting(client: LaffaClient, { userId, centerId }: { userId: string; centerId: number }, onChange: () => void): () => void {
  // supabase-js gives the same channel for the same name, also one that the page before is still closing.
  watchers += 1
  const channel = client
    .channel(`crafting-of-${userId}-${watchers}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_request_offers', filter: `center_id=eq.${centerId}` }, onChange)
    // Realtime cannot filter a deletion: all it has is the key of the row.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'service_request_offers' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests', filter: `craftsman_id=eq.${userId}` }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange()
    })
  return () => void client.removeChannel(channel)
}
