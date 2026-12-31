import type { AccountStatus, Database, ServiceStatus } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import type { MyComplaint } from './my-orders'
import { CHOICE, type Choice, toChoice } from './names'
import { sendAll } from './pages'
import { OPEN_SERVICE, OVER_SERVICE, SERVICE_BASE, type ServiceBase, type ServiceBaseRow, toServiceBase } from './services'

// Requests for craftsmen as admins see them, among the orders. They read everything, and step in when one is stuck.

type Tables = Database['public']['Tables']

export type AdminServiceSummary = ServiceBase & {
  kind: 'service'
  customerName: string
  center: Choice
  /** When craftsmen were offered it, which is again when an admin gives it back. Null while nobody is. */
  offeredAt: string | null
  acceptedAt: string | null
  /** When it was over. */
  closedAt: string | null
  /** The account of whoever has it was stopped. They read nothing of it any more. */
  isCraftsmanSuspended: boolean
}

export type ServiceEvent = {
  key: string
  kind:
    | 'pending' | 'claimed' | 'assigned' | 'released' | 'quoted' | 'requoted' | 'approved' | 'declined' | 'completed' | 'cancelledByCustomer' | 'cancelledByLaffa'
  at: string
  craftsmanName: string | null
  /** Of a price. */
  cents: number | null
  /** An admin closed it in the place of the craftsman. */
  isByLaffa: boolean
  /** Why Laffa called it off. Only admins read it. */
  reason: string | null
}

export type AdminService = AdminServiceSummary & {
  tradeId: number
  customerId: string
  description: string
  photos: string[]
  contact: { phone: string; street: string; landmark: string | null; floor: string | null } | null
  /** How many requests the customer called off after somebody had accepted, before this one. */
  cancelledBefore: number
  craftsman: { id: string; name: string; phone: string | null; rating: number | null; ratingCount: number; jobs: number } | null
  /** The last price. `before` is the one that it took the place of, if the amount is another. */
  quote: { cents: number; work: string; at: string; before: { cents: number } | null } | null
  review: { stars: number; comment: string | null; reply: string | null } | null
  /** By either side, the newest first. */
  complaints: Pick<MyComplaint, 'id' | 'kind'>[]
  /** The oldest first. */
  events: ServiceEvent[]
}

const ACCOUNT = 'profile:profiles!craftsmen_profile_id_fkey(status)'
const SUMMARY = `${SERVICE_BASE}, accepted_at, closed_at, center:centers(${CHOICE}), offer:service_request_offers(created_at), contact:service_request_contacts(customer_name),
  craftsman:craftsmen!service_requests_craftsman_id_fkey(${ACCOUNT})` as const

type SummaryRow = ServiceBaseRow & {
  accepted_at: string | null
  closed_at: string | null
  center: { id: number; name_ar: string; name_en: string }
  offer: { created_at: string } | null
  contact: { customer_name: string } | null
  craftsman: { profile: { status: AccountStatus } } | null
}

const toSummary = (row: SummaryRow): AdminServiceSummary => ({
  kind: 'service',
  ...toServiceBase(row),
  customerName: row.contact?.customer_name ?? '',
  center: toChoice(row.center),
  offeredAt: row.offer?.created_at ?? null,
  acceptedAt: row.accepted_at,
  closedAt: row.closed_at,
  isCraftsmanSuspended: row.craftsman?.profile.status === 'suspended',
})

/** Everything that is not over. */
export const readOpenServices = async (client: LaffaClient): Promise<AdminServiceSummary[]> =>
  (await sendAll((from, to) => client.from('service_requests').select(SUMMARY).in('status', OPEN_SERVICE).order('created_at').order('id').range(from, to))).map(toSummary)

/** What is over, the newest first. */
export async function readDoneServices(client: LaffaClient, { before, limit }: { before: string | null; limit: number }): Promise<AdminServiceSummary[]> {
  let request = client.from('service_requests').select(SUMMARY).in('status', OVER_SERVICE)
  if (before) request = request.lt('created_at', before)
  const { data } = await send(request.order('created_at', { ascending: false }).limit(limit))
  return (data ?? []).map(toSummary)
}

export async function readServicesByNumber(client: LaffaClient, number: number): Promise<AdminServiceSummary[]> {
  const { data } = await send(client.from('service_requests').select(SUMMARY).eq('number', number))
  return (data ?? []).map(toSummary)
}

type HistoryRow = Pick<Tables['service_request_status_history']['Row'], 'id' | 'from_status' | 'to_status' | 'craftsman_id' | 'actor_id' | 'created_at'> & {
  craftsman: { full_name: string | null } | null
}

function eventKind({ from_status, to_status, craftsman_id, actor_id }: HistoryRow, customerId: string): ServiceEvent['kind'] {
  switch (to_status) {
    case 'pending':
      return from_status === null ? 'pending' : 'released'
    case 'accepted':
      return actor_id === craftsman_id ? 'claimed' : 'assigned'
    case 'rejected_after_quote':
      return 'declined'
    case 'cancelled':
      return actor_id === customerId ? 'cancelledByCustomer' : 'cancelledByLaffa'
    default:
      return to_status
  }
}

type QuoteRow = Pick<Tables['service_quotes']['Row'], 'id' | 'quote_cents' | 'created_at'>

/** The changes of the status, with every price where it was written. */
function toEvents(history: readonly HistoryRow[], quotes: readonly QuoteRow[], customerId: string, cancelReason: string | null): ServiceEvent[] {
  const changes = history
    // The first price is also a change of the status.
    .filter(({ to_status }) => to_status !== 'quoted')
    .toSorted((a, b) => a.id - b.id)
    .map((row): ServiceEvent => {
      const kind = eventKind(row, customerId)
      return {
        key: `status-${row.id}`, kind, at: row.created_at, craftsmanName: row.craftsman?.full_name ?? null, cents: null,
        isByLaffa: kind === 'completed' && row.actor_id !== row.craftsman_id, reason: kind === 'cancelledByLaffa' ? cancelReason : null,
      }
    })
  const prices = quotes
    .toSorted((a, b) => a.id - b.id)
    .map((row, index): ServiceEvent => ({
      key: `price-${row.id}`, kind: index === 0 ? 'quoted' : 'requoted', at: row.created_at, craftsmanName: null, cents: row.quote_cents, isByLaffa: false, reason: null,
    }))
  return [...changes, ...prices].toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))
}

/** What a customer called off although somebody had accepted. Laffa leaves a reason when it calls one off. */
export async function countLateCancels(client: LaffaClient, customerId: string, before?: string): Promise<number> {
  let request = client
    .from('service_requests')
    .select('id, reason:service_cancel_reasons(request_id)', { count: 'exact', head: true })
    .eq('customer_id', customerId)
    .eq('status', 'cancelled')
    .eq('cancelled_from', 'accepted')
    .is('reason', null)
  if (before) request = request.lt('created_at', before)
  return (await send(request)).count ?? 0
}

/** Null if there is no such request. */
export async function readAdminService(client: LaffaClient, id: string): Promise<AdminService | null> {
  const { data: row } = await send(
    client
      .from('service_requests')
      .select(
        `${SERVICE_BASE}, accepted_at, closed_at, center:centers(${CHOICE}), offer:service_request_offers(created_at), trade_id, customer_id, description, quote_note, quoted_at,
         craftsman_id, craftsman_name, craftsman_phone, craftsman:craftsmen!service_requests_craftsman_id_fkey(rating_avg, rating_count, completed_jobs, ${ACCOUNT}),
         contact:service_request_contacts(customer_name, phone, street, landmark, floor), photos:service_request_photos(photo_path),
         history:service_request_status_history(id, from_status, to_status, craftsman_id, actor_id, created_at,
           craftsman:profiles!service_request_status_history_craftsman_id_fkey(full_name)),
         quotes:service_quotes(id, quote_cents, created_at), cancel_reason:service_cancel_reasons(reason),
         review:craftsman_reviews(stars, comment, reply), complaints(id, kind, created_at)`,
      )
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  const { contact, craftsman } = row
  const before = row.quotes.toSorted((a, b) => b.id - a.id)[1]?.quote_cents
  return {
    ...toSummary(row),
    tradeId: row.trade_id,
    customerId: row.customer_id,
    description: row.description,
    photos: row.photos.map((photo) => photo.photo_path),
    contact: contact && { phone: contact.phone, street: contact.street, landmark: contact.landmark, floor: contact.floor },
    cancelledBefore: await countLateCancels(client, row.customer_id, row.created_at),
    craftsman:
      row.craftsman_id === null
        ? null
        : {
            id: row.craftsman_id,
            name: row.craftsman_name ?? '',
            phone: row.craftsman_phone,
            rating: craftsman?.rating_avg ?? null,
            ratingCount: craftsman?.rating_count ?? 0,
            jobs: craftsman?.completed_jobs ?? 0,
          },
    quote:
      row.quote_cents === null || row.quoted_at === null
        ? null
        : { cents: row.quote_cents, work: row.quote_note ?? '', at: row.quoted_at, before: before === undefined || before === row.quote_cents ? null : { cents: before } },
    review: row.review,
    complaints: row.complaints.toSorted((a, b) => b.created_at.localeCompare(a.created_at)).map(({ id: complaintId, kind }) => ({ id: complaintId, kind })),
    events: toEvents(row.history, row.quotes, row.customer_id, row.cancel_reason?.reason ?? null),
  }
}

export type CenterCraftsman = {
  id: string
  name: string
  phone: string | null
  isAvailable: boolean
  /** An open request that is for now. */
  hasNow: boolean
  /** Open ones at some other time. */
  hasVisits: boolean
}

type Wanted = Pick<AdminService, 'id' | 'center' | 'tradeId' | 'on' | 'period'>

/**
 * Whom an admin can give a request to: those of its town and trade whose subscription runs, and who are nowhere else at
 * that time. The free ones first. assign_service decides again.
 */
export function centerCraftsmenQuery(client: LaffaClient, { id, center, tradeId, on, period }: Wanted) {
  return queryOptions({
    queryKey: ['admin-orders', 'craftsmen', id],
    async queryFn(): Promise<CenterCraftsman[]> {
      const [craftsmen, settings] = await Promise.all([
        // With what they still have to do, wherever it is: they may have moved here from another town.
        sendAll((from, to) =>
          client
            .from('craftsmen')
            .select(
              'is_available, profile:profiles!inner(id, full_name, phone), trades:craftsman_trades!inner(trade_id), subscription:craftsman_subscriptions(status, ends_at), jobs:service_requests!service_requests_craftsman_id_fkey(timing, scheduled_on, scheduled_period)',
            )
            .eq('center_id', center.id)
            .eq('trades.trade_id', tradeId)
            .eq('profile.status', 'active')
            .is('profile.deleted_at', null)
            .in('jobs.status', ['accepted', 'quoted', 'approved'])
            .order('profile_id')
            .range(from, to),
        ),
        send(client.from('platform_settings').select('subscription_cents').single()),
      ])
      const isFree = settings.data.subscription_cents === null
      return craftsmen.flatMap(({ is_available, profile, subscription, jobs }) => {
        const isRunning = subscription !== null && subscription.status !== 'expired' && (isFree || Date.parse(subscription.ends_at) > Date.now())
        const isElsewhere = on !== null && jobs.some((job) => job.scheduled_on === on && job.scheduled_period === period)
        if (!isRunning || isElsewhere) return []
        return [{
          id: profile.id, name: profile.full_name ?? '', phone: profile.phone, isAvailable: is_available,
          hasNow: jobs.some(({ timing }) => timing === 'now'), hasVisits: jobs.some(({ timing }) => timing === 'scheduled'),
        }]
      }).toSorted((a, b) => Number(b.isAvailable) - Number(a.isAvailable) || Number(a.hasNow) - Number(b.hasNow))
    },
  })
}

/** `fromCraftsmanId` is who has the request as far as the admin knows. request_changed if that is not so any more. */
export async function assignService(client: LaffaClient, { id, craftsmanId, fromCraftsmanId }: { id: string; craftsmanId: string; fromCraftsmanId: string | null }): Promise<void> {
  await send(client.rpc('assign_service', { p_id: id, p_craftsman_id: craftsmanId, p_from_craftsman_id: fromCraftsmanId ?? undefined }))
}

/** Offers the request to every craftsman of its trade again. */
export async function releaseService(client: LaffaClient, id: string, fromCraftsmanId: string): Promise<void> {
  await send(client.rpc('release_service', { p_id: id, p_from_craftsman_id: fromCraftsmanId }))
}

/** Only admins will read the reason. The status and the craftsman are what the admin saw: request_changed if that is not so any more. */
export async function adminCancelService(
  client: LaffaClient,
  { id, reason, fromStatus, fromCraftsmanId }: { id: string; reason: string; fromStatus: ServiceStatus; fromCraftsmanId: string | null },
): Promise<void> {
  await send(client.rpc('admin_cancel_service', { p_id: id, p_reason: reason, p_from_status: fromStatus, p_from_craftsman_id: fromCraftsmanId ?? undefined }))
}
