import { type AccountStatus, AppError, type Database, type Named, type OrderStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import {
  type AdminService, type AdminServiceSummary, readAdminService, readDoneServices, readOpenServices, readServicesByNumber,
} from './admin-services'
import { isUuid, type LaffaClient, send } from './client'
import { CHOICE, type Choice, toChoice } from './names'
import { noteOf, type OrderItem, prescriptionsOf, toOrderItems } from './orders'
import { atMostEvery, CALM, newest, oldest, sendAll } from './pages'
import {
  type AdminPrescription, type AdminPrescriptionSummary, isPrescriptionOpen, type PrescriptionEvent, readAdminPrescription, readDonePrescriptions,
  readOpenPrescriptions, readPrescriptionsByNumber, TOLD, toPrescriptionEvents,
} from './prescriptions'
import { isServiceOpen } from './services'

// Admins only: they read every order, and step in when one is stuck. Closing one that is on its way is
// markDelivered and markFailed, as for a driver. Prescriptions that are no orders are among them, only to be read,
// and so are the requests for craftsmen, which admin-services.ts is about.

type Tables = Database['public']['Tables']

export type AdminOrderSummary = {
  kind: 'order'
  id: string
  number: number
  status: OrderStatus
  storeName: string
  storeNameEn: string | null
  customerName: string
  zone: Named
  center: Choice
  createdAt: string
  /** When drivers were offered it, which is again when an admin gives it back. Null while nobody is. */
  offeredAt: string | null
  /** The one who has it. They cannot see it any more. */
  isDriverSuspended: boolean
  /** The same for the store. */
  isStoreSuspended: boolean
}

/** What an admin finds in the list of orders. */
export type AdminWork = AdminOrderSummary | AdminPrescriptionSummary | AdminServiceSummary

export type AdminOrderEvent = {
  id: number
  kind:
    | 'pending' | 'accepted' | 'rejected' | 'claimed' | 'assigned' | 'released' | 'picked_up' | 'delivered' | 'failed'
    | 'cancelledByCustomer' | 'cancelledByLaffa'
  at: string
  driverName: string | null
  /** An admin closed it in the place of the driver. */
  isByLaffa: boolean
  reason: string | null
}

export type AdminOrder = AdminOrderSummary & {
  customerId: string
  store: { phone: string; address: string }
  /** The phone is wiped when the order is over. */
  driver: { id: string; name: string; phone: string | null } | null
  contact: { phone: string; street: string; landmark: string | null; floor: string | null } | null
  /** How many orders the customer did not take before this one. */
  failedBefore: number
  isReturnable: boolean
  failure: Database['public']['Enums']['delivery_failure'] | null
  prepMinutes: number | null
  /** What the driver pays the store, gets from the customer, and keeps. */
  payCents: number
  collectCents: number
  feeCents: number
  /** What a coupon and the balance of the customer took off. */
  laffaCents: number
  note: string | null
  /** The photo of the prescription that an item needed, or those that the whole order came from. */
  prescriptionPaths: string[]
  items: OrderItem[]
  /** It began as a prescription, so there is a chat. */
  isFromPrescription: boolean
  /** From one to five stars. Null until the customer rates them. */
  ratings: { store: number | null; driver: number | null }
  /** The newest one about this order. */
  complaintId: string | null
  /** How a quote became this order, before anything else. Empty for an order from a cart. */
  prescriptionEvents: PrescriptionEvent[]
  /** The oldest first. */
  events: AdminOrderEvent[]
}

/** The key of everything that an admin reads about orders. */
export const ADMIN_ORDERS_KEY = ['admin-orders']

const SUMMARY = `id, number, status, store_name, store_name_en, customer_name, zone_name_ar, zone_name_en, created_at, center:centers(${CHOICE}),
  offer:order_offers(created_at), driver:profiles!orders_driver_id_fkey(status),
  store:stores!orders_store_id_fkey(merchant:profiles!stores_merchant_id_fkey(status))` as const

const OPEN: OrderStatus[] = ['pending', 'accepted', 'driver_assigned', 'picked_up']
/** Realtime may lose its connection without noticing. */
const OFTEN = 15_000

type SummaryRow = Pick<
  Tables['orders']['Row'],
  'id' | 'number' | 'status' | 'store_name' | 'store_name_en' | 'customer_name' | 'zone_name_ar' | 'zone_name_en' | 'created_at'
> & {
  center: { id: number; name_ar: string; name_en: string }
  offer: { created_at: string } | null
  driver: { status: AccountStatus } | null
  store: { merchant: { status: AccountStatus } }
}

const toSummary = (row: SummaryRow): AdminOrderSummary => ({
  kind: 'order',
  id: row.id,
  number: row.number,
  status: row.status,
  storeName: row.store_name,
  storeNameEn: row.store_name_en,
  customerName: row.customer_name,
  zone: { nameAr: row.zone_name_ar, nameEn: row.zone_name_en },
  center: toChoice(row.center),
  createdAt: row.created_at,
  offeredAt: row.offer?.created_at ?? null,
  isDriverSuspended: row.driver?.status === 'suspended',
  isStoreSuspended: row.store.merchant.status === 'suspended',
})

/** Everything that is not over, the oldest first. */
export function adminOpenOrdersQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...ADMIN_ORDERS_KEY, 'open'],
    async queryFn(): Promise<AdminWork[]> {
      const readOrders = sendAll((from, to) =>
        client
          .from('orders')
          .select(SUMMARY)
          .in('status', OPEN)
          .order('created_at')
          .order('id')
          .range(from, to),
      )
      const [rows, prescriptions, services] = await Promise.all([readOrders, readOpenPrescriptions(client), readOpenServices(client)])
      return oldest<AdminWork>([rows.map(toSummary), prescriptions, services])
    },
    refetchInterval: OFTEN,
  })
}

const PAGE_SIZE = 30

/** What is over, the newest first. */
export function adminDoneOrdersQuery(client: LaffaClient) {
  return infiniteQueryOptions({
    queryKey: [...ADMIN_ORDERS_KEY, 'done'],
    async queryFn({ pageParam }): Promise<AdminWork[]> {
      let request = client.from('orders').select(SUMMARY).in('status', ['rejected', 'cancelled', 'delivered', 'failed'])
      if (pageParam) request = request.lt('created_at', pageParam)
      const page = { before: pageParam, limit: PAGE_SIZE }
      const [{ data }, prescriptions, services] = await Promise.all([
        send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE)),
        readDonePrescriptions(client, page),
        readDoneServices(client, page),
      ])
      // What does not fit comes with the next page.
      return newest<AdminWork>([(data ?? []).map(toSummary), prescriptions, services], PAGE_SIZE)
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** The one order, prescription or request for a craftsman with this number, or none. */
export function adminOrderByNumberQuery(client: LaffaClient, number: number) {
  return queryOptions({
    queryKey: [...ADMIN_ORDERS_KEY, 'number', number],
    async queryFn(): Promise<AdminWork[]> {
      const [{ data }, prescriptions, services] = await Promise.all([
        send(client.from('orders').select(SUMMARY).eq('number', number)),
        readPrescriptionsByNumber(client, number),
        readServicesByNumber(client, number),
      ])
      return newest<AdminWork>([(data ?? []).map(toSummary), prescriptions, services])
    },
    refetchInterval: OFTEN,
  })
}

type HistoryRow = Pick<Tables['order_status_history']['Row'], 'id' | 'from_status' | 'to_status' | 'driver_id' | 'actor_id' | 'reason' | 'created_at'> & {
  driver: { full_name: string | null } | null
}

function eventKind({ from_status, to_status, driver_id, actor_id }: HistoryRow, customerId: string): AdminOrderEvent['kind'] {
  if (to_status === 'accepted') return from_status === 'driver_assigned' ? 'released' : 'accepted'
  if (to_status === 'driver_assigned') return actor_id === driver_id ? 'claimed' : 'assigned'
  if (to_status === 'cancelled') return actor_id === customerId ? 'cancelledByCustomer' : 'cancelledByLaffa'
  return to_status
}

const toEvents = (rows: readonly HistoryRow[], customerId: string, cancelReason: string | null): AdminOrderEvent[] =>
  rows
    .toSorted((a, b) => a.id - b.id)
    .map((row) => ({
      id: row.id,
      kind: eventKind(row, customerId),
      at: row.created_at,
      driverName: row.driver?.full_name ?? null,
      isByLaffa: (row.to_status === 'delivered' || row.to_status === 'failed') && row.actor_id !== row.driver_id,
      // Why Laffa cancelled is kept apart: the customer and the driver read the history too.
      reason: row.to_status === 'cancelled' ? cancelReason : row.reason,
    }))

/** What an order that began as a prescription still has of it, with the times that an order from a cart does not have. */
const PRESCRIPTION = `prescription:prescription_requests(customer_note, created_at, first_reply_at, quoted_at, closed_at, images:prescription_images(image_path, position), ${TOLD})` as const

/** An order, or under the same id a prescription that is none yet, or the request for a craftsman that has this id. */
export function adminOrderQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...ADMIN_ORDERS_KEY, 'one', id],
    async queryFn(): Promise<AdminOrder | AdminPrescription | AdminService> {
      if (!isUuid(id)) throw new AppError('order_not_found')
      const readOrder = () => send(
        client
          .from('orders')
          .select(
            `${SUMMARY}, customer_id, driver_id, store_phone, store_address, driver_name, driver_phone, note, failure, is_returnable, prep_minutes,
             cancel_reason:order_cancel_reasons(reason), private_note:order_private_notes(note), ${PRESCRIPTION},
             store_review:store_reviews(stars), driver_review:driver_reviews(stars), complaints(id, created_at),
             items_total_cents, delivery_fee_cents, payment:order_payments(cash_due_cents),
             contact:order_contacts(phone, street, landmark, floor),
             items:order_items(id, name, pieces, grams, options, line_total_cents, prescription_path, position),
             history:order_status_history(id, from_status, to_status, driver_id, actor_id, reason, created_at,
               driver:profiles!order_status_history_driver_id_fkey(full_name))`,
          )
          .eq('id', id)
          .maybeSingle(),
      )
      let { data: row } = await readOrder()
      if (!row) {
        const [prescription, service] = await Promise.all([readAdminPrescription(client, id), readAdminService(client, id)])
        if (service) return service
        if (prescription && prescription.status !== 'accepted') return prescription
        // It was accepted between the two answers.
        if (prescription) ({ data: row } = await readOrder())
        if (!row) throw new AppError('order_not_found')
      }
      const { count } = await send(
        client.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', row.customer_id).eq('status', 'failed').lt('created_at', row.created_at),
      )
      return {
        ...toSummary(row),
        customerId: row.customer_id,
        store: { phone: row.store_phone, address: row.store_address },
        driver: row.driver_id === null ? null : { id: row.driver_id, name: row.driver_name ?? '', phone: row.driver_phone },
        contact: row.contact,
        failedBefore: count ?? 0,
        isReturnable: row.is_returnable,
        failure: row.failure,
        prepMinutes: row.prep_minutes,
        payCents: row.items_total_cents,
        collectCents: row.payment?.cash_due_cents ?? 0,
        feeCents: row.delivery_fee_cents,
        laffaCents: row.payment ? row.items_total_cents + row.delivery_fee_cents - row.payment.cash_due_cents : 0,
        note: noteOf(row),
        prescriptionPaths: prescriptionsOf(row),
        items: toOrderItems(row.items),
        isFromPrescription: row.prescription !== null,
        ratings: { store: row.store_review?.stars ?? null, driver: row.driver_review?.stars ?? null },
        complaintId: row.complaints.toSorted((a, b) => b.created_at.localeCompare(a.created_at))[0]?.id ?? null,
        prescriptionEvents: row.prescription ? toPrescriptionEvents({ ...row.prescription, prep_minutes: row.prep_minutes }, 'accepted', row.items_total_cents, null) : [],
        events: toEvents(row.history, row.customer_id, row.cancel_reason?.reason ?? null).filter(
          // Those two were made with the quote, in the moment when the customer accepted it.
          ({ kind }) => !row.prescription || (kind !== 'pending' && kind !== 'accepted'),
        ),
      }
    },
    // An order that is over does not change any more.
    refetchInterval({ state: { data } }) {
      if (!data) return false
      if (data.kind === 'service') return isServiceOpen(data.status) ? OFTEN : false
      return (data.kind === 'order' ? OPEN.includes(data.status) : isPrescriptionOpen(data.status)) ? OFTEN : false
    },
  })
}

export type CenterDriver = { id: string; name: string; phone: string | null; isAvailable: boolean; openOrders: number }

/** Whom an admin can give an order to: the available ones first, and those with less to do before the others. */
export function centerDriversQuery(client: LaffaClient, centerId: number) {
  return queryOptions({
    queryKey: [...ADMIN_ORDERS_KEY, 'drivers', centerId],
    async queryFn(): Promise<{ maxOpenOrders: number; drivers: CenterDriver[] }> {
      const [drivers, orders, center] = await Promise.all([
        sendAll((from, to) =>
          client
            .from('drivers')
            .select('is_available, profile:profiles!inner(id, full_name, phone)')
            .eq('center_id', centerId)
            .eq('profile.status', 'active')
            .is('profile.deleted_at', null)
            .order('profile_id')
            .range(from, to),
        ),
        sendAll((from, to) =>
          client
            .from('orders')
            .select('id, driver_id')
            .eq('center_id', centerId)
            .in('status', ['driver_assigned', 'picked_up'])
            .order('id')
            .range(from, to),
        ),
        send(client.from('centers').select('max_open_orders_per_driver').eq('id', centerId).single()),
      ])
      return {
        maxOpenOrders: center.data.max_open_orders_per_driver,
        drivers: drivers
          .map(({ is_available, profile }) => ({
            id: profile.id,
            name: profile.full_name ?? '',
            phone: profile.phone,
            isAvailable: is_available,
            openOrders: orders.filter((order) => order.driver_id === profile.id).length,
          }))
          .toSorted((a, b) => Number(b.isAvailable) - Number(a.isAvailable) || a.openOrders - b.openOrders),
      }
    },
  })
}

/** `fromDriverId` is who has the order as far as the admin knows. order_changed if that is not so any more. */
export async function assignOrder(
  client: LaffaClient,
  { orderId, driverId, fromDriverId }: { orderId: string; driverId: string; fromDriverId: string | null },
): Promise<void> {
  await send(client.rpc('assign_order', { p_order_id: orderId, p_driver_id: driverId, p_from_driver_id: fromDriverId ?? undefined }))
}

/** Offers the order to every driver again. */
export async function releaseOrder(client: LaffaClient, id: string, fromDriverId: string): Promise<void> {
  await send(client.rpc('release_order', { p_order_id: id, p_from_driver_id: fromDriverId }))
}

/** The store will read the reason. The status and the driver are what the admin saw: order_changed if that is not so any more. */
export async function adminCancelOrder(
  client: LaffaClient,
  { orderId, reason, fromStatus, fromDriverId }: { orderId: string; reason: string; fromStatus: OrderStatus; fromDriverId: string | null },
): Promise<void> {
  await send(
    client.rpc('admin_cancel_order', {
      p_order_id: orderId, p_reason: reason, p_from_status: fromStatus, p_from_driver_id: fromDriverId ?? undefined,
    }),
  )
}

let watchers = 0

/** Calls back when any order, prescription or request for a craftsman changes, and each time the connection is there again. Returns what ends it. */
export function watchAllOrders(client: LaffaClient, onChange: () => void): () => void {
  // supabase-js gives the same channel for the same name, also one that the page before is still closing.
  watchers += 1
  const tell = atMostEvery(CALM, onChange)
  const channel = client
    .channel(`all-orders-${watchers}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prescription_requests' }, tell)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange()
    })
  return () => {
    tell.stop()
    void client.removeChannel(channel)
  }
}
