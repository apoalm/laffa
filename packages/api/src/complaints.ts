import { AppError, type Database, type OrderStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { countLateCancels } from './admin-services'
import { isUuid, type LaffaClient, send } from './client'
import { CHOICE, type Choice, toChoice } from './names'
import { type OrderItem, toOrderItems } from './orders'

// Problems with orders: customers and drivers write them, and admins answer. Everything but the report of a driver is for admins only.

type Enums = Database['public']['Enums']

/** The key of everything that an admin reads about complaints, and about the customers who write them. */
export const COMPLAINTS_KEY = ['complaints']
const MINUTE = 60_000
const PAGE_SIZE = 30

export type ComplaintSummary = {
  id: string
  kind: Enums['complaint_kind']
  status: Enums['complaint_status']
  at: string
  resolvedAt: string | null
  /** A store did not repay them. Customers write all the others. */
  isByDriver: boolean
  orderNumber: number
  storeName: string
  storeNameEn: string | null
  reporterName: string
}

const SUMMARY = `id, kind, status, created_at, resolved_at, reporter:profiles!complaints_reporter_id_fkey(id, full_name, phone),
  order:orders!inner(id, number, store_name, store_name_en)` as const

type SummaryRow = Pick<Database['public']['Tables']['complaints']['Row'], 'id' | 'kind' | 'status' | 'created_at' | 'resolved_at'> & {
  reporter: { full_name: string | null }
  order: { number: number; store_name: string; store_name_en: string | null }
}

const toSummary = (row: SummaryRow): ComplaintSummary => ({
  id: row.id,
  kind: row.kind,
  status: row.status,
  at: row.created_at,
  resolvedAt: row.resolved_at,
  isByDriver: row.kind === 'refund_refused',
  orderNumber: row.order.number,
  storeName: row.order.store_name,
  storeNameEn: row.order.store_name_en,
  reporterName: row.reporter.full_name ?? '',
})

/** What waits for an answer, the oldest first. */
export function openComplaintsQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...COMPLAINTS_KEY, 'open'],
    async queryFn(): Promise<ComplaintSummary[]> {
      const { data } = await send(client.from('complaints').select(SUMMARY).eq('status', 'open').order('created_at').order('id'))
      return (data ?? []).map(toSummary)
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
      return (data ?? []).map(toSummary)
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.resolvedAt ?? null)),
  })
}

export type Complaint = ComplaintSummary & {
  description: string
  /** The paths of the photos, which are private. */
  photos: string[]
  reporter: { id: string; name: string; phone: string | null }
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
  /** What became of it. */
  answer: string | null
  byName: string | null
  refundedCents: number
  isChargedToStore: boolean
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
             order:orders!inner(id, number, store_name, store_name_en, customer_id, status, delivered_at, returned_at, created_at, store_phone, store_address,
               items_total_cents, delivery_fee_cents, center:centers(${CHOICE}), payment:order_payments(cash_due_cents, wallet_cents, coupon_discount_cents),
               entries:wallet_entries(type, amount_cents, complaint_id),
               items:order_items(id, name, pieces, grams, options, line_total_cents, position))`,
          )
          .eq('id', id)
          .maybeSingle(),
      )
      if (!row) throw new AppError('complaint_not_found')
      const { order } = row
      const summary = toSummary(row)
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
        description: row.description,
        photos: row.photos.map((photo) => photo.photo_path),
        reporter: { id: row.reporter.id, name: summary.reporterName, phone: row.reporter.phone },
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
        answer: row.resolution,
        byName: row.by?.full_name ?? null,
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
