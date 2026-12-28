import { AppError, type Database, type Named, type OrderStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { isUuid, type LaffaClient, send } from './client'
import { toNames } from './names'
import { noteOf } from './orders'

// The orders of a customer.

type Tables = Database['public']['Tables']
type Enums = Database['public']['Enums']

export const MY_ORDERS_KEY = ['my-orders']

export type SentOrder = {
  number: number
  storeName: string
  storeNameEn: string | null
  zone: Named
  addressLabel: string | null
  cashCents: number | null
}

/** What a customer sees right after the order. */
export function sentOrderQuery(client: LaffaClient, orderId: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'sent', orderId],
    async queryFn(): Promise<SentOrder> {
      const { data } = await send(
        client
          .from('orders')
          .select(
            'number, store_name, store_name_en, zone_name_ar, zone_name_en, contact:order_contacts(address_label), payment:order_payments(cash_due_cents)',
          )
          .eq('id', orderId)
          .maybeSingle(),
      )
      if (!data) throw new AppError('order_not_found')
      return {
        number: data.number,
        storeName: data.store_name,
        storeNameEn: data.store_name_en,
        zone: { nameAr: data.zone_name_ar, nameEn: data.zone_name_en },
        addressLabel: data.contact?.address_label ?? null,
        cashCents: data.payment?.cash_due_cents ?? null,
      }
    },
  })
}

/** An item as it was ordered. */
export type MyOrderItem = {
  id: number
  /** Null once the store deleted it. */
  productId: string | null
  name: string
  nameEn: string | null
  /** One of the two, as the item was sold. */
  pieces: number | null
  grams: number | null
  /** The first orders did not keep the ids. */
  options: { id: string | null; name: string; nameEn: string | null; priceCents: number }[]
  /** For one piece or one kilo, with its extras. */
  unitCents: number
  /** The same before the offer. */
  beforeCents: number
  totalCents: number
}

export type MyOrderSummary = {
  id: string
  /** What the site called it before it was sent. */
  requestId: string | null
  number: number
  status: OrderStatus
  storeId: string
  storeName: string
  storeNameEn: string | null
  /** Null if customers do not see the store any more. */
  store: { logoPath: string | null; section: Pick<Tables['sections']['Row'], 'color' | 'icon'> } | null
  /** The town of the store. */
  centerId: number
  payment: {
    cashCents: number
    /** What Laffa took off. */
    couponCents: number
    walletCents: number
    hasCoupon: boolean
  }
  createdAt: string
  items: MyOrderItem[]
}

export type MyComplaint = {
  id: string
  kind: Enums['complaint_kind']
  description: string
  status: Enums['complaint_status']
  /** What an admin wrote. */
  answer: string | null
}

export type MyOrder = MyOrderSummary & {
  zone: Named
  originalCents: number
  itemsDiscountCents: number
  orderDiscountCents: number
  deliveryFeeCents: number
  /** From the store to the area. Null if nobody said how long that takes. */
  deliveryMinutes: number | null
  prepMinutes: number | null
  acceptedAt: string | null
  driver: { name: string; phone: string | null } | null
  note: string | null
  /** What the store wrote when it rejected the order. */
  reason: string | null
  failure: Enums['delivery_failure'] | null
  address: { label: string; street: string; landmark: string | null; floor: string | null } | null
  /** The oldest first. */
  history: { status: OrderStatus; at: string }[]
  isCancelledByMe: boolean
  /** The newest first. */
  complaints: MyComplaint[]
}

const OPEN = ['pending', 'accepted', 'driver_assigned', 'picked_up'] as const satisfies readonly OrderStatus[]
const OVER = ['delivered', 'rejected', 'cancelled', 'failed'] as const satisfies readonly OrderStatus[]
/** Whether something is still going to happen with it. */
export const isOnItsWay = (status: OrderStatus) => (OPEN as readonly OrderStatus[]).includes(status)

/** Realtime may lose its connection without noticing. */
const ASK_AGAIN = 30_000

const SUMMARY = `id, request_id, number, status, store_id, store_name, store_name_en, center_id, created_at,
  store:stores(logo_path, section:sections(color, icon)), payment:order_payments(cash_due_cents, coupon_id, coupon_discount_cents, wallet_cents),
  items:order_items(id, product_id, name, name_en, pieces, grams, unit_original_cents, unit_price_cents, options, line_total_cents, position)` as const

type ItemRow = Pick<
  Tables['order_items']['Row'],
  | 'id' | 'product_id' | 'name' | 'name_en' | 'pieces' | 'grams' | 'unit_original_cents' | 'unit_price_cents' | 'options' | 'line_total_cents'
  | 'position'
>
type SummaryRow = Pick<
  Tables['orders']['Row'],
  'id' | 'request_id' | 'number' | 'status' | 'store_id' | 'store_name' | 'store_name_en' | 'center_id' | 'created_at'
> & {
  // The policies of stores hide some of them.
  store: { logo_path: string | null; section: Pick<Tables['sections']['Row'], 'color' | 'icon'> | null } | null
  payment: Pick<Tables['order_payments']['Row'], 'cash_due_cents' | 'coupon_id' | 'coupon_discount_cents' | 'wallet_cents'> | null
  items: ItemRow[]
}

/** The options are a copy from the menu, which the database wrote as json. */
function toOptions(options: unknown): MyOrderItem['options'] {
  if (!Array.isArray(options)) return []
  const textOf = (value: unknown) => (typeof value === 'string' ? value : null)
  return options.flatMap((option: unknown) => {
    const { id, name, name_en, price_cents } = (option ?? {}) as { id?: unknown; name?: unknown; name_en?: unknown; price_cents?: unknown }
    if (typeof name !== 'string') return []
    return [{ id: textOf(id), name, nameEn: textOf(name_en), priceCents: typeof price_cents === 'number' ? price_cents : 0 }]
  })
}

const toItem = (row: ItemRow): MyOrderItem => ({
  id: row.id,
  productId: row.product_id,
  name: row.name,
  nameEn: row.name_en,
  pieces: row.pieces,
  grams: row.grams,
  options: toOptions(row.options),
  unitCents: row.unit_price_cents,
  beforeCents: row.unit_original_cents,
  totalCents: row.line_total_cents,
})

const toMyOrder = (row: SummaryRow): MyOrderSummary => ({
  id: row.id,
  requestId: row.request_id,
  number: row.number,
  status: row.status,
  storeId: row.store_id,
  storeName: row.store_name,
  storeNameEn: row.store_name_en,
  store: row.store?.section ? { logoPath: row.store.logo_path, section: row.store.section } : null,
  centerId: row.center_id,
  payment: {
    cashCents: row.payment?.cash_due_cents ?? 0,
    couponCents: row.payment?.coupon_discount_cents ?? 0,
    walletCents: row.payment?.wallet_cents ?? 0,
    hasCoupon: (row.payment?.coupon_id ?? null) !== null,
  },
  createdAt: row.created_at,
  items: row.items.toSorted((a, b) => a.position - b.position || a.id - b.id).map(toItem),
})

/** What is on its way to the customer, the newest first. */
export function myOrdersQuery(client: LaffaClient, userId: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'open', userId],
    async queryFn(): Promise<MyOrderSummary[]> {
      const { data } = await send(
        client.from('orders').select(SUMMARY).eq('customer_id', userId).in('status', OPEN).order('created_at', { ascending: false }),
      )
      return (data ?? []).map(toMyOrder)
    },
    refetchInterval: ({ state }) => (state.data?.length ? ASK_AGAIN : false),
  })
}

const PAGE_SIZE = 20

/** The orders that are over, the newest first. */
export function myPastOrdersQuery(client: LaffaClient, userId: string) {
  return infiniteQueryOptions({
    queryKey: [...MY_ORDERS_KEY, 'past', userId],
    async queryFn({ pageParam }): Promise<MyOrderSummary[]> {
      let request = client.from('orders').select(SUMMARY).eq('customer_id', userId).in('status', OVER)
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map(toMyOrder)
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** One order with all that its customer may know. */
export function myOrderQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'one', id],
    async queryFn(): Promise<MyOrder> {
      // The database would call a link that was cut short an error.
      if (!isUuid(id)) throw new AppError('order_not_found')
      const { data: row } = await send(
        client
          .from('orders')
          .select(
            `${SUMMARY}, customer_id, zone_name_ar, zone_name_en, items_original_cents, items_discount_cents, offer_discount_cents,
             delivery_fee_cents, delivery_minutes, prep_minutes, accepted_at, driver_name, driver_phone, note, status_reason, failure,
             private_note:order_private_notes(note),
             contact:order_contacts(address_label, street, landmark, floor),
             history:order_status_history(id, to_status, created_at, actor_id), complaints(id, kind, description, status, resolution, created_at)`,
          )
          .eq('id', id)
          .maybeSingle(),
      )
      if (!row) throw new AppError('order_not_found')
      const { contact } = row
      const history = row.history.toSorted((a, b) => a.id - b.id)
      return {
        ...toMyOrder(row),
        zone: toNames({ name_ar: row.zone_name_ar, name_en: row.zone_name_en }),
        originalCents: row.items_original_cents,
        itemsDiscountCents: row.items_discount_cents,
        orderDiscountCents: row.offer_discount_cents,
        deliveryFeeCents: row.delivery_fee_cents,
        deliveryMinutes: row.delivery_minutes,
        prepMinutes: row.prep_minutes,
        acceptedAt: row.accepted_at,
        driver: row.driver_name === null ? null : { name: row.driver_name, phone: row.driver_phone },
        note: noteOf(row),
        reason: row.status_reason,
        failure: row.failure,
        address: contact && { label: contact.address_label, street: contact.street, landmark: contact.landmark, floor: contact.floor },
        history: history.map((one) => ({ status: one.to_status, at: one.created_at })),
        isCancelledByMe: history.some((one) => one.to_status === 'cancelled' && one.actor_id === row.customer_id),
        complaints: row.complaints
          .toSorted((a, b) => b.created_at.localeCompare(a.created_at))
          .map(({ id: complaintId, kind, description, status, resolution }) => ({ id: complaintId, kind, description, status, answer: resolution })),
      }
    },
    refetchInterval: ({ state }) => (state.data && isOnItsWay(state.data.status) ? ASK_AGAIN : false),
  })
}

/** Only until the store accepts. After that it is order_changed. */
export async function cancelOrder(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('cancel_order', { p_order_id: id }))
}

let watchers = 0

/**
 * Calls back when an order of the customer changes, and each time the connection is there again, for what
 * happened in the meantime. It only says that there is something to read. Returns what ends it.
 */
export function watchMyOrders(client: LaffaClient, userId: string, onChange: () => void): () => void {
  // supabase-js gives the same channel for the same name, also one that the page before is still closing.
  watchers += 1
  const channel = client
    .channel(`orders-of-${userId}-${watchers}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `customer_id=eq.${userId}` }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange()
    })
  return () => void client.removeChannel(channel)
}
