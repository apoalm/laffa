import { AppError, type Database, type Named, type OrderStatus, type ServiceStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { countLateCancels } from './admin-services'
import { isUuid, type LaffaClient, send } from './client'
import { CHOICE, type Choice, toChoice } from './names'
import { type OrderItem, toOrderItems } from './orders'
import type { RequestedTrade } from './services'

// Problems with orders and with the jobs of craftsmen: customers, drivers and craftsmen write them, and admins answer.
// Everything but the report of a driver is for admins only.

type Enums = Database['public']['Enums']

/** The key of everything that an admin reads about complaints, and about the customers who write them. */
export const COMPLAINTS_KEY = ['complaints']
const MINUTE = 60_000
const PAGE_SIZE = 30

type Common = {
  id: string
  kind: Enums['complaint_kind']
  status: Enums['complaint_status']
  at: string
  resolvedAt: string | null
  reporterName: string
  /** Who wrote it. */
  role: 'customer' | 'driver' | 'craftsman'
}

export type OrderComplaintSummary = Common & {
  about: 'order'
  /** A store did not repay them. Customers write all the others. */
  isByDriver: boolean
  orderNumber: number
  storeName: string
  storeNameEn: string | null
}

/** About the job of a craftsman, by either side. */
export type ServiceComplaintSummary = Common & { about: 'service'; number: number; trade: RequestedTrade }

export type ComplaintSummary = OrderComplaintSummary | ServiceComplaintSummary

const SUMMARY = `id, kind, status, created_at, resolved_at, reporter:profiles!complaints_reporter_id_fkey(id, full_name, phone),
  order:orders(id, number, store_name, store_name_en),
  request:service_requests(id, number, trade_name_ar, trade_name_en, craftsman_id, trade:trades!service_requests_trade_id_fkey(icon))` as const

type SummaryRow = Pick<Database['public']['Tables']['complaints']['Row'], 'id' | 'kind' | 'status' | 'created_at' | 'resolved_at'> & {
  reporter: { id: string; full_name: string | null }
  order: { number: number; store_name: string; store_name_en: string | null } | null
  request: { number: number; trade_name_ar: string; trade_name_en: string; craftsman_id: string | null; trade: { icon: string } | null } | null
}

const toCommon = (row: SummaryRow) => ({ id: row.id, kind: row.kind, status: row.status, at: row.created_at, resolvedAt: row.resolved_at, reporterName: row.reporter.full_name ?? '' })

function toOrderSummary(row: SummaryRow, order: NonNullable<SummaryRow['order']>): OrderComplaintSummary {
  const isByDriver = row.kind === 'refund_refused'
  return {
    ...toCommon(row), about: 'order', role: isByDriver ? 'driver' : 'customer', isByDriver, orderNumber: order.number, storeName: order.store_name, storeNameEn: order.store_name_en,
  }
}

const toServiceSummary = (row: SummaryRow, request: NonNullable<SummaryRow['request']>): ServiceComplaintSummary => ({
  ...toCommon(row),
  about: 'service',
  // Something else can be wrong for both of them.
  role: row.reporter.id === request.craftsman_id ? 'craftsman' : 'customer',
  number: request.number,
  trade: { nameAr: request.trade_name_ar, nameEn: request.trade_name_en, icon: request.trade?.icon ?? null },
})

/** The database keeps every complaint about exactly one of the two. */
const toSummaries = (rows: readonly SummaryRow[]): ComplaintSummary[] =>
  rows.flatMap((row): ComplaintSummary[] => (row.request ? [toServiceSummary(row, row.request)] : row.order ? [toOrderSummary(row, row.order)] : []))

/** What waits for an answer, the oldest first. */
export function openComplaintsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...COMPLAINTS_KEY, 'open'],
    async queryFn(): Promise<ComplaintSummary[]> {
      const { data } = await send(client.from('complaints').select(SUMMARY).eq('status', 'open').order('created_at').order('id'))
      return toSummaries(data ?? [])
    },
    refetchInterval: MINUTE,
  })
}

/** What was answered, the last one first. */
export function doneComplaintsQuery(client: LaffaClient) {
  return infiniteQueryOptions({
    queryKey: [...COMPLAINTS_KEY, 'done'],
    async queryFn({ pageParam }): Promise<ComplaintSummary[]> {
      let request = client.from('complaints').select(SUMMARY).neq('status', 'open')
      if (pageParam) request = request.lt('resolved_at', pageParam)
      const { data } = await send(request.order('resolved_at', { ascending: false }).limit(PAGE_SIZE))
      return toSummaries(data ?? [])
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.resolvedAt ?? null)),
  })
}

type Written = {
  description: string
  /** The paths of the photos, which are private. */
  photos: string[]
  reporter: { id: string; name: string; phone: string | null }
  /** What became of it. */
  answer: string | null
  byName: string | null
}

export type OrderComplaint = OrderComplaintSummary & Written & {
  /** How many orders the customer did not take before this one. */
  failedBefore: number
  order: {
    id: string
    customerId: string
    status: OrderStatus
    deliveredAt: string | null
    store: { phone: string; address: string }
    center: Choice
    items: OrderItem[]
    /** After the offers of the store. */
    itemsCents: number
    feeCents: number
    /** The store says that it has the items of a failed order and repaid them, or Laffa did it in its place. */
    isReturned: boolean
  }
  /** In cash and from the wallet, without what a coupon took off. */
  paidCents: number
  /** What a coupon took off. Laffa paid it, so it does not go back. */
  couponCents: number
  /** What is left of that after other complaints about the order. */
  maxRefundCents: number
  refundedCents: number
  isChargedToStore: boolean
}

/** They paid in cash outside Laffa, so there is no money in the answer. */
export type ServiceComplaint = ServiceComplaintSummary & Written & {
  request: {
    id: string
    status: ServiceStatus
    quote: { cents: number; work: string } | null
    zone: Named
    center: Choice
    contact: { street: string; landmark: string | null; floor: string | null } | null
    customer: { id: string; name: string; phone: string | null; /** Requests that they called off after somebody had accepted. */ cancelledBefore: number }
    /** `complaintsBefore` is what customers said about them before this one. */
    craftsman: { id: string; name: string; phone: string | null; complaintsBefore: number } | null
  }
}

export type Complaint = OrderComplaint | ServiceComplaint

/** How many problems customers reported about a craftsman. Their own reports are about customers. */
export async function countComplaintsAbout(client: LaffaClient, craftsmanId: string, before?: string): Promise<number> {
  let request = client
    .from('complaints')
    .select('id, request:service_requests!inner(craftsman_id)', { count: 'exact', head: true })
    .eq('request.craftsman_id', craftsmanId)
    .neq('reporter_id', craftsmanId)
  if (before) request = request.lt('created_at', before)
  return (await send(request)).count ?? 0
}

export function complaintQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...COMPLAINTS_KEY, 'one', id],
    async queryFn(): Promise<Complaint> {
      if (!isUuid(id)) throw new AppError('complaint_not_found')
      const { data: row } = await send(
        client
          .from('complaints')
          .select(
            `id, kind, status, created_at, resolved_at, description, resolution, reporter:profiles!complaints_reporter_id_fkey(id, full_name, phone),
             by:profiles!complaints_resolved_by_fkey(full_name), photos:complaint_photos(photo_path),
             request:service_requests(id, number, trade_name_ar, trade_name_en, customer_id, craftsman_id, status, quote_cents, quote_note, created_at, zone_name_ar, zone_name_en,
               trade:trades!service_requests_trade_id_fkey(icon), center:centers(${CHOICE}), contact:service_request_contacts(customer_name, phone, street, landmark, floor),
               craftsman:craftsmen!service_requests_craftsman_id_fkey(profile:profiles!craftsmen_profile_id_fkey(full_name, phone))),
             order:orders(id, number, store_name, store_name_en, customer_id, status, delivered_at, returned_at, created_at, store_phone, store_address,
               items_total_cents, delivery_fee_cents, center:centers(${CHOICE}), payment:order_payments(cash_due_cents, wallet_cents, coupon_discount_cents),
               entries:wallet_entries(type, amount_cents, complaint_id),
               items:order_items(id, name, pieces, grams, options, line_total_cents, position))`,
          )
          .eq('id', id)
          .maybeSingle(),
      )
      if (!row) throw new AppError('complaint_not_found')
      const { order, request } = row
      const written: Written = {
        description: row.description,
        photos: row.photos.map((photo) => photo.photo_path),
        reporter: { id: row.reporter.id, name: row.reporter.full_name ?? '', phone: row.reporter.phone },
        answer: row.resolution,
        byName: row.by?.full_name ?? null,
      }
      if (request) {
        const { contact, craftsman, craftsman_id: craftsmanId } = request
        const [cancelledBefore, complaintsBefore] = await Promise.all([
          countLateCancels(client, request.customer_id, request.created_at),
          craftsmanId ? countComplaintsAbout(client, craftsmanId, row.created_at) : 0,
        ])
        return {
          ...toServiceSummary(row, request),
          ...written,
          request: {
            id: request.id,
            status: request.status,
            quote: request.quote_cents === null ? null : { cents: request.quote_cents, work: request.quote_note ?? '' },
            zone: { nameAr: request.zone_name_ar, nameEn: request.zone_name_en },
            center: toChoice(request.center),
            contact: contact && { street: contact.street, landmark: contact.landmark, floor: contact.floor },
            customer: { id: request.customer_id, name: contact?.customer_name ?? '', phone: contact?.phone ?? null, cancelledBefore },
            craftsman: craftsmanId === null ? null : { id: craftsmanId, name: craftsman?.profile.full_name ?? '', phone: craftsman?.profile.phone ?? null, complaintsBefore },
          },
        }
      }
      if (!order) throw new AppError('complaint_not_found')
      const summary = toOrderSummary(row, order)
      const failed = summary.isByDriver
        ? null
        : await send(
            client.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', order.customer_id).eq('status', 'failed').lt('created_at', order.created_at),
          )
      const sum = (entries: typeof order.entries) => entries.reduce((cents, entry) => cents + entry.amount_cents, 0)
      const own = order.entries.filter((entry) => entry.complaint_id === row.id)
      const paidCents = order.payment ? order.payment.cash_due_cents + order.payment.wallet_cents : 0
      return {
        ...summary,
        ...written,
        failedBefore: failed?.count ?? 0,
        order: {
          id: order.id,
          customerId: order.customer_id,
          status: order.status,
          deliveredAt: order.delivered_at,
          store: { phone: order.store_phone, address: order.store_address },
          center: toChoice(order.center),
          items: toOrderItems(order.items),
          itemsCents: order.items_total_cents,
          feeCents: order.delivery_fee_cents,
          isReturned: order.returned_at !== null,
        },
        paidCents,
        couponCents: order.payment?.coupon_discount_cents ?? 0,
        maxRefundCents: paidCents - sum(order.entries.filter((entry) => entry.type === 'refund')),
        refundedCents: sum(own.filter((entry) => entry.amount_cents > 0)),
        isChargedToStore: own.some((entry) => entry.type === 'store_refund'),
      }
    },
  })
}

/** The reporter reads the answer. complaint_changed if somebody else gave one, and order_changed if the store repaid the driver already. */
export async function resolveComplaint(
  client: LaffaClient,
  { id, accept, answer, refundCents, chargeStore }: { id: string; accept: boolean; answer: string; refundCents: number; chargeStore: boolean },
): Promise<void> {
  await send(
    client.rpc('resolve_complaint', { p_complaint_id: id, p_accept: accept, p_answer: answer, p_refund_cents: refundCents, p_charge_store: chargeStore }),
  )
}

/** A driver says that a store took the items back and did not repay them. */
export async function reportUnpaidReturn(client: LaffaClient, { orderId, description }: { orderId: string; description: string }): Promise<void> {
  await send(client.rpc('report_unpaid_return', { p_order_id: orderId, p_description: description }))
}

export type Customer = {
  id: string
  name: string
  phone: string | null
  isSuspended: boolean
  since: string
  /** Of their last order, or of their last request for a craftsman if they never ordered. */
  center: Choice | null
  delivered: number
  /** Orders that they did not take. */
  failed: number
  /** Requests for craftsmen that were done, and those that they called off after somebody had accepted. */
  jobs: number
  cancelledJobs: number
  complaints: number
}

/** Somebody who orders, with what they did so far. The wallet is balanceQuery. */
export function customerQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...COMPLAINTS_KEY, 'customer', id],
    async queryFn(): Promise<Customer> {
      if (!isUuid(id)) throw new AppError('customer_not_found')
      const { data: row } = await send(client.from('profiles').select('id, full_name, phone, status, created_at').eq('id', id).eq('role', 'customer').maybeSingle())
      if (!row) throw new AppError('customer_not_found')
      const countOf = async (status: 'delivered' | 'failed') =>
        (await send(client.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', id).eq('status', status))).count ?? 0
      const [delivered, failed, jobs, cancelledJobs, complaints, last, lastJob] = await Promise.all([
        countOf('delivered'),
        countOf('failed'),
        send(client.from('service_requests').select('id', { count: 'exact', head: true }).eq('customer_id', id).eq('status', 'completed')),
        countLateCancels(client, id),
        send(client.from('complaints').select('id', { count: 'exact', head: true }).eq('reporter_id', id)),
        send(client.from('orders').select(`center:centers(${CHOICE})`).eq('customer_id', id).order('created_at', { ascending: false }).limit(1)),
        send(client.from('service_requests').select(`center:centers(${CHOICE})`).eq('customer_id', id).order('created_at', { ascending: false }).limit(1)),
      ])
      const center = (last.data?.[0] ?? lastJob.data?.[0])?.center
      return {
        id: row.id,
        name: row.full_name ?? '',
        phone: row.phone,
        isSuspended: row.status === 'suspended',
        since: row.created_at,
        center: center ? toChoice(center) : null,
        delivered,
        failed,
        jobs: jobs.count ?? 0,
        cancelledJobs,
        complaints: complaints.count ?? 0,
      }
    },
  })
}
