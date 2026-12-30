import { type Database, type Driving, drivingSchema, type Named, type OrderStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { isUuid, type LaffaClient, send, sendOne } from './client'
import { type OrderItem, toOrderItems } from './orders'

// What a driver sees and does.

type Tables = Database['public']['Tables']
type Failure = Database['public']['Enums']['delivery_failure']

/** An order that waits for a driver. There is nothing about the customer in it but the area. */
export type DriverOffer = {
  orderId: string
  storeName: string
  storeNameEn: string | null
  storeZone: Named
  zone: Named
  payCents: number
  collectCents: number
  earnCents: number
  /** What the customer does not pay, and Laffa puts in the wallet of the driver after the delivery. */
  laffaCents: number
  readyAt: string
}

export type DriverOrderSummary = {
  id: string
  number: number
  status: OrderStatus
  storeName: string
  storeNameEn: string | null
  zone: Named
  /** What the driver pays the store, gets from the customer, and keeps. */
  payCents: number
  collectCents: number
  earnCents: number
  /** What the customer does not pay, and Laffa puts in the wallet of the driver after the delivery. */
  laffaCents: number
  isReturnable: boolean
  returnedAt: string | null
  failure: Failure | null
  readyAt: string | null
  deliveredAt: string | null
  createdAt: string
  /** An admin gave it to them. They did not take it themselves. */
  isAssignedByLaffa: boolean
  /** What they paid for a failed order came from Laffa, and not from the store. */
  isRepaidByLaffa: boolean
}

/** That a store did not repay the driver, and what Laffa said about it. */
export type DriverReport = { id: string; description: string; status: Database['public']['Enums']['complaint_status']; answer: string | null }

export type DriverOrder = DriverOrderSummary & {
  store: { phone: string; address: string }
  customerName: string
  /** Only while the order is with the driver. */
  contact: {
    phone: string
    street: string
    landmark: string | null
    floor: string | null
    location: { latitude: number; longitude: number } | null
  } | null
  note: string | null
  /** The driver gets a closed bag then. The database shows them neither the items nor the note. */
  hasPrescription: boolean
  items: OrderItem[]
  /** The newest first. */
  reports: DriverReport[]
}

/** The key of everything about driving. */
export const DRIVING_KEY = ['driving']

/** Realtime may lose its connection without noticing, and a phone in a pocket must hear an order all the same. */
const ALWAYS = { refetchInterval: 15_000, refetchIntervalInBackground: true } as const

export function drivingQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...DRIVING_KEY, 'state'],
    async queryFn(): Promise<Driving> {
      const { data } = await send(client.rpc('my_driving'))
      return drivingSchema.parse(data)
    },
    ...ALWAYS,
  })
}

/** Says whether the driver wants orders. Those that they have stay with them. */
export async function setAvailable(client: LaffaClient, userId: string, isAvailable: boolean): Promise<void> {
  await sendOne(client.from('drivers').update({ is_available: isAvailable }).eq('profile_id', userId).select('profile_id').single())
}

/** The orders that the driver may take now, the oldest first. RLS leaves it empty for somebody who may take none. */
export function driverOffersQuery(client: LaffaClient) {
  return queryOptions({
    queryKey: [...DRIVING_KEY, 'offers'],
    async queryFn(): Promise<DriverOffer[]> {
      const { data } = await send(
        client
          .from('order_offers')
          .select(
            'order_id, store_name, store_name_en, store_zone_ar, store_zone_en, zone_ar, zone_en, pay_store_cents, collect_cents, earn_cents, ready_at',
          )
          .order('created_at')
          .order('order_id'),
      )
      return (data ?? []).map((row) => ({
        orderId: row.order_id,
        storeName: row.store_name,
        storeNameEn: row.store_name_en,
        storeZone: { nameAr: row.store_zone_ar, nameEn: row.store_zone_en },
        zone: { nameAr: row.zone_ar, nameEn: row.zone_en },
        payCents: row.pay_store_cents,
        collectCents: row.collect_cents,
        earnCents: row.earn_cents,
        laffaCents: row.pay_store_cents + row.earn_cents - row.collect_cents,
        readyAt: row.ready_at,
      }))
    },
    ...ALWAYS,
  })
}

const SUMMARY = `id, number, status, driver_id, store_name, store_name_en, zone_name_ar, zone_name_en, items_total_cents, delivery_fee_cents, is_returnable,
  returned_at, failure, accepted_at, prep_minutes, delivered_at, created_at, payment:order_payments(cash_due_cents),
  history:order_status_history(id, to_status, actor_id), entries:wallet_entries(type)` as const

type SummaryRow = Pick<
  Tables['orders']['Row'],
  | 'id' | 'number' | 'status' | 'store_name' | 'store_name_en' | 'zone_name_ar' | 'zone_name_en' | 'items_total_cents' | 'delivery_fee_cents'
  | 'is_returnable' | 'returned_at' | 'failure' | 'accepted_at' | 'prep_minutes' | 'delivered_at' | 'created_at'
> & {
  payment: { cash_due_cents: number } | null
  history: { id: number; to_status: OrderStatus; actor_id: string | null }[]
  /** Only those of the driver: RLS leaves out the others. */
  entries: { type: Database['public']['Enums']['wallet_entry_type'] }[]
}

function toSummary(row: SummaryRow, userId: string): DriverOrderSummary {
  const totalCents = row.items_total_cents + row.delivery_fee_cents
  const collectCents = row.payment?.cash_due_cents ?? totalCents
  const given = row.history.filter((one) => one.to_status === 'driver_assigned').toSorted((a, b) => a.id - b.id).at(-1)
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    storeName: row.store_name,
    storeNameEn: row.store_name_en,
    zone: { nameAr: row.zone_name_ar, nameEn: row.zone_name_en },
    payCents: row.items_total_cents,
    collectCents,
    earnCents: row.delivery_fee_cents,
    laffaCents: totalCents - collectCents,
    isReturnable: row.is_returnable,
    returnedAt: row.returned_at,
    failure: row.failure,
    readyAt: row.accepted_at && new Date(Date.parse(row.accepted_at) + (row.prep_minutes ?? 0) * 60_000).toISOString(),
    deliveredAt: row.delivered_at,
    createdAt: row.created_at,
    isAssignedByLaffa: given !== undefined && given.actor_id !== userId,
    isRepaidByLaffa: row.entries.some(({ type }) => type === 'failed_order_compensation'),
  }
}

/** What is with the driver, the oldest first. Items that have to go back to their store count too. */
export function driverOrdersQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...DRIVING_KEY, 'orders', userId],
    async queryFn(): Promise<DriverOrderSummary[]> {
      const { data } = await send(
        client
          .from('orders')
          .select(SUMMARY)
          .eq('driver_id', userId)
          .or('status.in.(driver_assigned,picked_up),and(status.eq.failed,is_returnable.is.true,returned_at.is.null)')
          .order('created_at')
          .order('id'),
      )
      return (data ?? []).map((row) => toSummary(row, userId))
    },
    ...ALWAYS,
  })
}

const PAGE_SIZE = 30

/** The orders that are over, the newest first. */
export function driverDoneOrdersQuery(client: LaffaClient, userId: string) {
  return infiniteQueryOptions({
    queryKey: [...DRIVING_KEY, 'done', userId],
    async queryFn({ pageParam }): Promise<DriverOrderSummary[]> {
      let request = client
        .from('orders')
        .select(SUMMARY)
        .eq('driver_id', userId)
        .or('status.in.(delivered,cancelled),and(status.eq.failed,or(is_returnable.is.false,returned_at.not.is.null))')
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map((row) => toSummary(row, userId))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** Null once it is not with the driver. It is no error, which would leave the customer in the data that was read before. */
export function driverOrderQuery(client: LaffaClient, id: string, userId: string) {
  return queryOptions({
    queryKey: [...DRIVING_KEY, 'one', id],
    async queryFn(): Promise<DriverOrder | null> {
      if (!isUuid(id)) return null
      const { data: row } = await send(
        client
          .from('orders')
          .select(
            `${SUMMARY}, store_phone, store_address, customer_name, note, has_prescription,
             contact:order_contacts(phone, street, landmark, floor, latitude, longitude),
             items:order_items(id, name, pieces, grams, options, line_total_cents, position),
             complaints(id, description, status, resolution, created_at)`,
          )
          .eq('id', id)
          .eq('driver_id', userId)
          .maybeSingle(),
      )
      if (!row) return null
      const { contact } = row
      return {
        ...toSummary(row, userId),
        store: { phone: row.store_phone, address: row.store_address },
        customerName: row.customer_name,
        contact: contact && {
          phone: contact.phone,
          street: contact.street,
          landmark: contact.landmark,
          floor: contact.floor,
          location:
            contact.latitude === null || contact.longitude === null ? null : { latitude: contact.latitude, longitude: contact.longitude },
        },
        note: row.note,
        hasPrescription: row.has_prescription,
        items: toOrderItems(row.items),
        reports: row.complaints
          .toSorted((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .map(({ id: reportId, description, status, resolution }) => ({ id: reportId, description, status, answer: resolution })),
      }
    },
    // Realtime tells of the order, but not of an answer that leaves it as it is.
    refetchInterval: ({ state: { data } }) => (data?.reports.some((report) => report.status === 'open') ? 30_000 : false),
  })
}

/** Takes an order. order_taken if somebody was faster. */
export async function claimOrder(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('claim_order', { p_order_id: id }))
}

/** The driver paid the store and has the items. */
export async function markPickedUp(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('mark_picked_up', { p_order_id: id }))
}

/** The customer has the items and paid. An admin may say it for the driver. */
export async function markDelivered(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('mark_delivered', { p_order_id: id }))
}

/** The customer did not take the items. An admin may say it for the driver. */
export async function markFailed(client: LaffaClient, id: string, failure: Failure): Promise<void> {
  await send(client.rpc('mark_failed', { p_order_id: id, p_failure: failure }))
}

let watchers = 0

/**
 * Calls back when an order can be taken or is gone, when one of the driver changes, and each time the connection
 * is there again, for what came in the meantime. It only says that there is something to read. An order that an
 * admin takes away is not among them, since the driver may not see it any more. Returns what ends it.
 */
export function watchDriving(client: LaffaClient, { userId, centerId }: { userId: string; centerId: number }, onChange: () => void): () => void {
  // supabase-js gives the same channel for the same name, also one that the page before is still closing.
  watchers += 1
  const channel = client
    .channel(`driving-of-${userId}-${watchers}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'order_offers', filter: `center_id=eq.${centerId}` }, onChange)
    // Realtime cannot filter a deletion: all it has is the key of the row.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'order_offers' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `driver_id=eq.${userId}` }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange()
    })
  return () => void client.removeChannel(channel)
}
