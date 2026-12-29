import { AppError, type Database, type Named, type OrderStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send, supabaseCodeOf } from './client'
import { atMostEvery, CALM, newest, oldest, sendAll } from './pages'
import { photosOf, type PrescriptionRequest, readPrescription, readPrescriptions } from './prescriptions'

type Enums = Database['public']['Enums']
export type { OrderStatus }

/** What a merchant sees of an order. The phone and the address of the customer are in a table they cannot read. */
export type OrderSummary = {
  kind: 'order'
  id: string
  number: number
  status: OrderStatus
  customerName: string
  zone: Named
  itemCount: number
  /** What the driver pays the store. */
  totalCents: number
  createdAt: string
  acceptedAt: string | null
  prepMinutes: number | null
  driver: { name: string; phone: string | null } | null
  /** After a failed delivery the items come back. */
  isReturnable: boolean
  returnedAt: string | null
  failure: Enums['delivery_failure'] | null
  /** Why it was rejected or cancelled. */
  reason: string | null
  /** What the customer wrote since the store looked, if they have a chat about a prescription. */
  unread: number
}

export type OrderItem = {
  id: number
  name: string
  /** One of the two, as the item is sold. */
  pieces: number | null
  grams: number | null
  options: { group: string; name: string }[]
  totalCents: number
  /** It was ordered with a prescription. */
  needsPrescription: boolean
}

export type Order = OrderSummary & {
  /** It began as a prescription, so there is a chat. */
  isFromPrescription: boolean
  note: string | null
  /** The photo of the prescription that an item needed, or those that the whole order came from. */
  prescriptionPaths: string[]
  originalCents: number
  itemsDiscountCents: number
  orderDiscountCents: number
  items: OrderItem[]
}

/** What a store has to do: an order, or a prescription that is none yet. */
export type StoreWork = OrderSummary | PrescriptionRequest

/** The key of everything about orders. */
export const ORDERS_KEY = ['orders']
export const OPEN_ORDERS_KEY = [...ORDERS_KEY, 'open']

const COLUMNS = `id, number, status, customer_name, zone_name_ar, zone_name_en, items_total_cents, created_at, accepted_at, prep_minutes,
  driver_name, driver_phone, is_returnable, returned_at, failure, status_reason,
  cancel_reason:order_cancel_reasons(reason)` as const
type Row = Pick<
  Database['public']['Tables']['orders']['Row'],
  | 'id' | 'number' | 'status' | 'customer_name' | 'zone_name_ar' | 'zone_name_en' | 'items_total_cents' | 'created_at' | 'accepted_at'
  | 'prep_minutes' | 'driver_name' | 'driver_phone' | 'is_returnable' | 'returned_at' | 'failure' | 'status_reason'
> & { cancel_reason: { reason: string } | null }

type Chat = { pharmacy_unread: number } | null

const toOrder = (row: Row, itemCount: number, chat: Chat): OrderSummary => ({
  kind: 'order',
  id: row.id,
  number: row.number,
  status: row.status,
  customerName: row.customer_name,
  zone: { nameAr: row.zone_name_ar, nameEn: row.zone_name_en },
  itemCount,
  totalCents: row.items_total_cents,
  createdAt: row.created_at,
  acceptedAt: row.accepted_at,
  prepMinutes: row.prep_minutes,
  driver: row.driver_name === null ? null : { name: row.driver_name, phone: row.driver_phone },
  isReturnable: row.is_returnable,
  returnedAt: row.returned_at,
  failure: row.failure,
  reason: row.status_reason ?? row.cancel_reason?.reason ?? null,
  unread: chat?.pharmacy_unread ?? 0,
})

/** A failed order that has to come back is still work for the store. */
export const waitsForReturn = (order: Pick<OrderSummary, 'status' | 'isReturnable' | 'returnedAt'>) =>
  order.status === 'failed' && order.isReturnable && !order.returnedAt

export const ORDER_TABS = ['new', 'active', 'done'] as const
export type OrderTab = (typeof ORDER_TABS)[number]

export function orderTab(order: Pick<OrderSummary, 'status' | 'isReturnable' | 'returnedAt'>): OrderTab {
  if (order.status === 'pending') return 'new'
  const isActive = order.status === 'accepted' || order.status === 'driver_assigned' || order.status === 'picked_up'
  return isActive || waitsForReturn(order) ? 'active' : 'done'
}

export function workTab(work: StoreWork): OrderTab {
  if (work.kind === 'order') return orderTab(work)
  // An accepted one is an order.
  // Without a quote the pharmacy owes one, and after it the customer may have asked for something else.
  if (work.status === 'pending' || (work.status === 'quoted' && work.waitingSince !== null)) return 'new'
  return work.status === 'quoted' || work.status === 'accepted' ? 'active' : 'done'
}

/**
 * The orders that somebody has to do something about, the oldest first. It asks again every 15 seconds, also
 * while the page is hidden: a sound has to follow even if realtime lost its connection without noticing.
 */
export function openOrdersQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: OPEN_ORDERS_KEY,
    async queryFn(): Promise<StoreWork[]> {
      const readOrders = sendAll((from, to) =>
        client
          .from('orders')
          .select(`${COLUMNS}, items:order_items(count), prescription:prescription_requests(pharmacy_unread)`)
          .eq('store_id', storeId)
          .or('status.in.(pending,accepted,driver_assigned,picked_up),and(status.eq.failed,is_returnable.is.true,returned_at.is.null)')
          .order('created_at')
          .order('id')
          .range(from, to),
      )
      const [rows, prescriptions] = await Promise.all([readOrders, readPrescriptions(client, storeId)])
      const orders = rows.map(({ items, prescription, ...row }) => toOrder(row, items[0]?.count ?? 0, prescription))
      return oldest<StoreWork>([orders, prescriptions])
    },
    refetchInterval: 15_000,
    refetchIntervalInBackground: true,
  })
}

const PAGE_SIZE = 30

/** The orders that are over, the newest first. */
export function doneOrdersQuery(client: LaffaClient, storeId: string) {
  return infiniteQueryOptions({
    queryKey: [...ORDERS_KEY, 'done'],
    async queryFn({ pageParam }): Promise<StoreWork[]> {
      let request = client
        .from('orders')
        .select(`${COLUMNS}, items:order_items(count), prescription:prescription_requests(pharmacy_unread)`)
        .eq('store_id', storeId)
        .or('status.in.(delivered,rejected,cancelled),and(status.eq.failed,or(is_returnable.is.false,returned_at.not.is.null))')
      if (pageParam) request = request.lt('created_at', pageParam)
      const [{ data }, prescriptions] = await Promise.all([
        send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE)),
        readPrescriptions(client, storeId, { before: pageParam, limit: PAGE_SIZE }),
      ])
      const orders = (data ?? []).map(({ items, prescription, ...row }) => toOrder(row, items[0]?.count ?? 0, prescription))
      // What does not fit comes with the next page.
      return newest<StoreWork>([orders, prescriptions], PAGE_SIZE)
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** The options are a copy from the menu, which the database wrote as json. */
function toOptions(options: unknown): OrderItem['options'] {
  if (!Array.isArray(options)) return []
  return options.flatMap((option: unknown) => {
    const { group, name } = (option ?? {}) as { group?: unknown; name?: unknown }
    return typeof group === 'string' && typeof name === 'string' ? [{ group, name }] : []
  })
}

type ItemRow = Pick<
  Database['public']['Tables']['order_items']['Row'],
  'id' | 'name' | 'pieces' | 'grams' | 'options' | 'line_total_cents' | 'position'
> & {
  /** Left out where nobody may see it. */
  prescription_path?: string | null
}

type FromPrescription = { customer_note: string | null; pharmacy_unread?: number; images: { image_path: string; position: number }[] } | null
/** What an order that began as a prescription still has of it. */
const PRESCRIPTION = 'prescription:prescription_requests(customer_note, pharmacy_unread, images:prescription_images(image_path, position))' as const

/** One photo is for all the items of a cart that need it. */
export function prescriptionsOf({ items, prescription }: { items: readonly ItemRow[]; prescription?: FromPrescription }): string[] {
  const path = items.find((row) => row.prescription_path)?.prescription_path
  return path ? [path] : photosOf(prescription?.images ?? [])
}

/** The note of an order with a prescription is in a place of its own, which its driver does not read. */
export const noteOf = (row: { note: string | null; private_note: { note: string } | null; prescription?: { customer_note: string | null } | null }) =>
  row.note ?? row.private_note?.note ?? row.prescription?.customer_note ?? null

/** In the order of the cart. */
export const toOrderItems = (rows: readonly ItemRow[]): OrderItem[] =>
  rows
    .toSorted((a, b) => a.position - b.position || a.id - b.id)
    .map((item) => ({
      id: item.id,
      name: item.name,
      pieces: item.pieces,
      grams: item.grams,
      options: toOptions(item.options),
      totalCents: item.line_total_cents,
      needsPrescription: Boolean(item.prescription_path),
    }))

/** Under the id of an order, or of a prescription that is none yet. */
export function orderQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...ORDERS_KEY, 'one', id],
    async queryFn(): Promise<Order | PrescriptionRequest> {
      const readOrder = () => send(
        client
          .from('orders')
          .select(
            `${COLUMNS}, note, private_note:order_private_notes(note), items_original_cents, items_discount_cents, offer_discount_cents,
             ${PRESCRIPTION}, items:order_items(id, name, pieces, grams, options, line_total_cents, prescription_path, position)`,
          )
          .eq('id', id)
          .single(),
      ).catch((error: unknown) => {
        if (error instanceof AppError && supabaseCodeOf(error.cause) === 'PGRST116') return { data: null }
        throw error
      })
      let { data: row } = await readOrder()
      if (!row) {
        const prescription = await readPrescription(client, id)
        if (prescription && prescription.status !== 'accepted') return prescription
        // It was accepted between the two answers.
        if (prescription) ({ data: row } = await readOrder())
        if (!row) throw new AppError('order_not_found')
      }
      return {
        ...toOrder(row, row.items.length, row.prescription),
        isFromPrescription: row.prescription !== null && row.prescription !== undefined,
        note: noteOf(row),
        prescriptionPaths: prescriptionsOf(row),
        originalCents: row.items_original_cents,
        itemsDiscountCents: row.items_discount_cents,
        orderDiscountCents: row.offer_discount_cents,
        items: toOrderItems(row.items),
      }
    },
  })
}

export async function acceptOrder(client: LaffaClient, id: string, prepMinutes: number): Promise<void> {
  await send(client.rpc('accept_order', { p_order_id: id, p_prep_minutes: prepMinutes }))
}

export async function rejectOrder(client: LaffaClient, id: string, reason: string): Promise<void> {
  await send(client.rpc('reject_order', { p_order_id: id, p_reason: reason }))
}

/** The store has the items of a failed order back, and repaid the driver. */
export async function confirmReturn(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('confirm_return', { p_order_id: id }))
}

/**
 * Calls back when an order or a prescription of the store changes, and each time the connection is there again, for what came in
 * the meantime. `onChat` comes at once for every message, and the lists follow. It only says that there is something to read. Returns what ends it.
 */
export function watchOrders(client: LaffaClient, storeId: string, onChange: () => void, onChat: () => void): () => void {
  const calm = atMostEvery(CALM, onChange)
  const channel = client
    .channel(`orders-of-${storeId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `store_id=eq.${storeId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prescription_requests', filter: `store_id=eq.${storeId}` }, () => {
      onChat()
      calm()
    })
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return
      onChange()
      onChat()
    })
  return () => {
    calm.stop()
    void client.removeChannel(channel)
  }
}
