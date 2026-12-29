import { AppError, type Database, type Named, type OrderQuote, orderQuoteSchema, type PrescriptionQuote, type PrescriptionStatus } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { QUOTE_KEY } from './cart'
import { type LaffaClient, requireUser, send } from './client'
import { CHOICE, type Choice, toChoice, toNames } from './names'
import { sendAll } from './pages'

// A prescription that a customer sent to a pharmacy. An accepted one is an order with the same id and number, and
// is read as one: my-orders.ts and orders.ts put the two together.

type Tables = Database['public']['Tables']
type RequestRow = Tables['prescription_requests']['Row']
type ItemRow = Pick<Tables['prescription_quote_items']['Row'], 'id' | 'name' | 'pieces' | 'unit_price_cents' | 'position'>
type ImageRow = Pick<Tables['prescription_images']['Row'], 'image_path' | 'position'>

export type PrescriptionItem = {
  id: number
  name: string
  pieces: number
  /** For one piece. Null if the pharmacy does not have it. */
  unitCents: number | null
}

type Common = {
  kind: 'prescription'
  id: string
  number: number
  status: PrescriptionStatus
  zone: Named
  createdAt: string
  /** What the pharmacy answered, once it did. It also names the quote: a corrected one has another time. */
  quotedAt: string | null
  expiresAt: string | null
  /** Since when the customer waits for the pharmacy. Null while it is up to them, and once it is over. */
  waitingSince: string | null
  /** When the chat ends by itself. The price of a quote may end before. Null while the pharmacy owes an answer. */
  closesAt: string | null
  /** What the other side wrote since the last look. */
  unread: number
  /** When it was over, however it ended. */
  closedAt: string | null
  prepMinutes: number | null
  /** What the customer wrote. */
  note: string | null
  pharmacistNote: string | null
  /** Why the pharmacy could not help. */
  reason: string | null
  /** The paths of one to three photos. */
  photos: string[]
  items: PrescriptionItem[]
}

const COMMON = `id, number, status, zone_name_ar, zone_name_en, created_at, quoted_at, expires_at, closed_at, prep_minutes, customer_note, pharmacist_note,
  status_reason, waiting_since, closes_at, images:prescription_images(image_path, position), items:prescription_quote_items(id, name, pieces, unit_price_cents, position)` as const
type CommonRow = Pick<
  RequestRow,
  | 'id' | 'number' | 'status' | 'zone_name_ar' | 'zone_name_en' | 'created_at' | 'quoted_at' | 'expires_at' | 'closed_at' | 'prep_minutes'
  | 'customer_note' | 'pharmacist_note' | 'status_reason' | 'waiting_since' | 'closes_at'
> & { images: ImageRow[]; items: ItemRow[] }

export const photosOf = (images: readonly ImageRow[]) => images.toSorted((a, b) => a.position - b.position).map((image) => image.image_path)

export const toPrescriptionItems = (rows: readonly ItemRow[]): PrescriptionItem[] =>
  rows.toSorted((a, b) => a.position - b.position).map(({ id, name, pieces, unit_price_cents }) => ({ id, name, pieces, unitCents: unit_price_cents }))

const toCommon = (row: CommonRow, unread: number): Common => ({
  kind: 'prescription',
  id: row.id,
  number: row.number,
  status: row.status,
  zone: toNames({ name_ar: row.zone_name_ar, name_en: row.zone_name_en }),
  createdAt: row.created_at,
  quotedAt: row.quoted_at,
  expiresAt: row.expires_at,
  closedAt: row.closed_at,
  prepMinutes: row.prep_minutes,
  note: row.customer_note,
  pharmacistNote: row.pharmacist_note,
  reason: row.status_reason,
  photos: photosOf(row.images),
  items: toPrescriptionItems(row.items),
  waitingSince: row.waiting_since,
  closesAt: row.closes_at,
  unread,
})

/** What the available items come to. */
export const quotedCents = (items: readonly PrescriptionItem[]) => items.reduce((sum, item) => sum + item.pieces * (item.unitCents ?? 0), 0)

// For the customer

export type MyPrescription = Common & {
  storeId: string
  storeName: string
  storeNameEn: string | null
  /** Null if customers do not see the pharmacy any more. */
  store: { logoPath: string | null; centerId: number; section: Pick<Tables['sections']['Row'], 'color' | 'icon'> } | null
  /** Where it was to go. Null once that address was deleted. */
  addressId: string | null
  zoneId: number
}

const MINE = `${COMMON}, store_id, store_name, store_name_en, address_id, zone_id, customer_unread, store:stores(logo_path, center_id, section:sections(color, icon))` as const
type MyRow = CommonRow &
  Pick<RequestRow, 'store_id' | 'store_name' | 'store_name_en' | 'address_id' | 'zone_id' | 'customer_unread'> & {
    // The policies of stores hide some of them.
    store: { logo_path: string | null; center_id: number; section: Pick<Tables['sections']['Row'], 'color' | 'icon'> | null } | null
  }

const toMine = (row: MyRow): MyPrescription => ({
  ...toCommon(row, row.customer_unread),
  storeId: row.store_id,
  storeName: row.store_name,
  storeNameEn: row.store_name_en,
  store: row.store?.section ? { logoPath: row.store.logo_path, centerId: row.store.center_id, section: row.store.section } : null,
  addressId: row.address_id,
  zoneId: row.zone_id,
})

const OPEN = ['pending', 'quoted'] as const satisfies readonly PrescriptionStatus[]
/** An accepted one is not here: its order is. */
const OVER = ['declined', 'rejected', 'cancelled', 'expired'] as const satisfies readonly PrescriptionStatus[]
/** Whether somebody still has to answer. */
export const isPrescriptionOpen = (status: PrescriptionStatus) => (OPEN as readonly PrescriptionStatus[]).includes(status)

type Page = { before: string | null; limit: number }

/** The newest first. A page has those before a time, and only those that are over. */
export async function readMyPrescriptions(client: LaffaClient, userId: string, page?: Page): Promise<MyPrescription[]> {
  let request = client.from('prescription_requests').select(MINE).eq('customer_id', userId).in('status', page ? OVER : OPEN)
  if (page?.before) request = request.lt('created_at', page.before)
  const sorted = request.order('created_at', { ascending: false })
  const { data } = await send(page ? sorted.limit(page.limit) : sorted)
  return (data ?? []).map(toMine)
}

export async function readMyPrescription(client: LaffaClient, id: string): Promise<MyPrescription | null> {
  const { data } = await send(client.from('prescription_requests').select(MINE).eq('id', id).maybeSingle())
  return data && toMine(data)
}

/** A prescription of the customer, whatever became of it: its photos can be sent again. */
export function myPrescriptionQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: ['my-orders', 'prescription', id],
    queryFn: () => readMyPrescription(client, id),
  })
}

type NewPrescription = {
  /** Who sends it, as the page knows it. */
  userId: string
  /** From the page. The same one never makes two requests. */
  requestId: string
  storeId: string
  addressId: string
  photos: readonly string[]
  note: string
}

/** Returns the id of the request. Sending it again after a lost answer is safe. */
export async function requestPrescription(client: LaffaClient, { userId, requestId, storeId, addressId, photos, note }: NewPrescription): Promise<string> {
  await requireUser(client, userId)
  const { data } = await send(
    client.rpc('request_prescription', { p_request_id: requestId, p_store_id: storeId, p_address_id: addressId, p_photos: [...photos], p_note: note }),
  )
  return data
}

/** Only until the pharmacy sends a quote. After that it is prescription_changed. */
export async function cancelPrescription(client: LaffaClient, id: string): Promise<void> {
  await send(client.rpc('cancel_prescription', { p_id: id }))
}

type WantedPrice = {
  id: string
  /** The quote on the page. Another one has another price. */
  quotedAt: string
  addressId: string
  couponCode: string | null
  usesWallet: boolean
}

/** What a quote costs with the delivery, and with what a coupon and the balance take off. */
export function prescriptionPriceQuery(client: LaffaClient, { id, quotedAt, addressId, couponCode, usesWallet }: WantedPrice) {
  return queryOptions({
    queryKey: [...QUOTE_KEY, 'prescription', id, quotedAt, addressId, couponCode, usesWallet],
    async queryFn(): Promise<OrderQuote> {
      const { data } = await send(
        client.rpc('price_prescription', {
          p_id: id, p_address_id: addressId, p_use_wallet: usesWallet, ...(couponCode !== null && { p_coupon_code: couponCode }),
        }),
      )
      const quote = orderQuoteSchema.safeParse(data)
      if (!quote.success) throw new AppError('unknown', { cause: quote.error })
      return quote.data
    },
  })
}

type Accepted = Pick<WantedPrice, 'id' | 'quotedAt' | 'addressId' | 'couponCode'> & {
  /** The cash that they saw, and what they saw come out of their balance. */
  totalCents: number
  walletCents: number
}

/** The order has the id of the request. Refused with quote_changed or price_changed if it is not what they saw any more. */
export async function acceptQuote(client: LaffaClient, { id, quotedAt, addressId, couponCode, totalCents, walletCents }: Accepted): Promise<void> {
  await send(
    client.rpc('accept_prescription_quote', {
      p_id: id, p_quoted_at: quotedAt, p_address_id: addressId, p_total_cents: totalCents, p_wallet_cents: walletCents,
      ...(couponCode !== null && { p_coupon_code: couponCode }),
    }),
  )
}

export async function declineQuote(client: LaffaClient, id: string, quotedAt: string): Promise<void> {
  await send(client.rpc('decline_prescription_quote', { p_id: id, p_quoted_at: quotedAt }))
}

// For admins, who read all of them and change none

export type AdminPrescriptionSummary = Pick<Common, 'kind' | 'id' | 'number' | 'status' | 'zone' | 'createdAt' | 'waitingSince' | 'quotedAt'> & {
  /** When the pharmacy answered for the first time, and when either side wrote for the last time. */
  firstReplyAt: string | null
  lastMessageAt: string
  storeName: string
  storeNameEn: string | null
  customerName: string
  center: Choice
}

export type PrescriptionEvent = {
  kind: 'sent' | 'firstReply' | 'quoted' | 'quotedAgain' | 'accepted' | 'declined' | 'rejected' | 'cancelled' | 'expired' | 'abandoned'
  at: string
  /** What a quote came to. */
  cents: number | null
  /** How long the pharmacy needs, as the quote says. */
  prepMinutes: number | null
  /** Why the pharmacy could not help. */
  reason: string | null
}

export type AdminPrescription = AdminPrescriptionSummary & Common & {
  customerId: string
  customerPhone: string | null
  store: { phone: string; address: string }
  /** The oldest first. */
  events: PrescriptionEvent[]
}

const SUMMARY = `id, number, status, zone_name_ar, zone_name_en, created_at, store_name, store_name_en, customer_name, quoted_at, waiting_since, first_reply_at, last_message_at,
  zone:zones(center:centers(${CHOICE}))` as const
type SummaryRow = Pick<
  RequestRow,
  | 'id' | 'number' | 'status' | 'zone_name_ar' | 'zone_name_en' | 'created_at' | 'store_name' | 'store_name_en' | 'customer_name' | 'waiting_since'
  | 'first_reply_at' | 'last_message_at' | 'quoted_at'
> & { zone: { center: { id: number; name_ar: string; name_en: string } } }

const toSummary = (row: SummaryRow): AdminPrescriptionSummary => ({
  kind: 'prescription',
  id: row.id,
  number: row.number,
  status: row.status,
  zone: toNames({ name_ar: row.zone_name_ar, name_en: row.zone_name_en }),
  createdAt: row.created_at,
  storeName: row.store_name,
  storeNameEn: row.store_name_en,
  customerName: row.customer_name,
  waitingSince: row.waiting_since,
  quotedAt: row.quoted_at,
  firstReplyAt: row.first_reply_at,
  lastMessageAt: row.last_message_at,
  center: toChoice(row.zone.center),
})

/** Those of every pharmacy that wait for somebody, the oldest first. */
export async function readOpenPrescriptions(client: LaffaClient): Promise<AdminPrescriptionSummary[]> {
  const rows = await sendAll((from, to) =>
    client.from('prescription_requests').select(SUMMARY).in('status', OPEN).order('created_at').order('id').range(from, to),
  )
  return rows.map(toSummary)
}

/** Those that are over, the newest first. */
export async function readDonePrescriptions(client: LaffaClient, { before, limit }: Page): Promise<AdminPrescriptionSummary[]> {
  let request = client.from('prescription_requests').select(SUMMARY).in('status', OVER)
  if (before) request = request.lt('created_at', before)
  const { data } = await send(request.order('created_at', { ascending: false }).limit(limit))
  return (data ?? []).map(toSummary)
}

/** The one with this number, unless it is an order. */
export async function readPrescriptionsByNumber(client: LaffaClient, number: number): Promise<AdminPrescriptionSummary[]> {
  const { data } = await send(client.from('prescription_requests').select(SUMMARY).eq('number', number).neq('status', 'accepted'))
  return (data ?? []).map(toSummary)
}

type PastRow = Pick<Tables['prescription_past_quotes']['Row'], 'quoted_at' | 'items' | 'prep_minutes'>
type Told = Pick<RequestRow, 'created_at' | 'first_reply_at' | 'quoted_at' | 'closed_at' | 'prep_minutes'> & { past: readonly PastRow[] }
/** What `toPrescriptionEvents` needs besides the times that every row has. */
export const TOLD = 'past:prescription_past_quotes(quoted_at, items, prep_minutes)' as const

/** A quote that was replaced is a copy, which the database wrote as json. */
export function toPastItems(items: unknown): PrescriptionItem[] {
  if (!Array.isArray(items)) return []
  return items.flatMap((item: unknown, index) => {
    const { name, pieces, price_cents } = (item ?? {}) as { name?: unknown; pieces?: unknown; price_cents?: unknown }
    if (typeof name !== 'string') return []
    return [{ id: index, name, pieces: typeof pieces === 'number' ? pieces : 1, unitCents: typeof price_cents === 'number' ? price_cents : null }]
  })
}

/** How a prescription ended, or null. One without a quote was given up by both. */
export function prescriptionEnd(status: PrescriptionStatus, quotedAt: string | null) {
  if (status === 'pending' || status === 'quoted') return null
  return status === 'expired' && quotedAt === null ? 'abandoned' : status
}

const centsOf = quotedCents

/** From the times that it has, as there is no table of its steps. `quotedCents` is what the quote came to. */
export function toPrescriptionEvents(row: Told, status: PrescriptionStatus, quotedCents: number, reason: string | null): PrescriptionEvent[] {
  const event = (kind: PrescriptionEvent['kind'], at: string, more: Partial<PrescriptionEvent> = {}): PrescriptionEvent => ({
    kind, at, cents: null, prepMinutes: null, reason: null, ...more,
  })
  const past = row.past.toSorted((a, b) => Date.parse(a.quoted_at) - Date.parse(b.quoted_at))
  const quotes = [
    ...past.map((one) => ({ at: one.quoted_at, cents: centsOf(toPastItems(one.items)), prepMinutes: one.prep_minutes })),
    ...(row.quoted_at === null ? [] : [{ at: row.quoted_at, cents: quotedCents, prepMinutes: row.prep_minutes }]),
  ]
  const end = prescriptionEnd(status, row.quoted_at)
  // A quote or a no may be the first answer, and says so itself.
  const isOwnReply = row.first_reply_at !== null && row.first_reply_at !== quotes[0]?.at && !(end === 'rejected' && row.first_reply_at === row.closed_at)
  return [
    event('sent', row.created_at),
    ...(isOwnReply && row.first_reply_at ? [event('firstReply', row.first_reply_at)] : []),
    ...quotes.map(({ at, cents, prepMinutes }, index) => event(index === 0 ? 'quoted' : 'quotedAgain', at, { cents, prepMinutes })),
    ...(row.closed_at === null || end === null ? [] : [event(end, row.closed_at, { reason })]),
  ]
}

export async function readAdminPrescription(client: LaffaClient, id: string): Promise<AdminPrescription | null> {
  const { data: row } = await send(
    client
      .from('prescription_requests')
      .select(`${SUMMARY}, ${COMMON}, ${TOLD}, customer_id, store:stores(phone, address), customer:profiles!prescription_requests_customer_id_fkey(phone)`)
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  // Admins read without a trace, so nothing is new to them.
  const common = toCommon(row, 0)
  return {
    ...common,
    ...toSummary(row),
    customerId: row.customer_id,
    customerPhone: row.customer.phone,
    store: row.store,
    events: toPrescriptionEvents(row, row.status, quotedCents(common.items), row.status_reason),
  }
}

// For the pharmacy

export type PrescriptionRequest = Common & {
  customerName: string
  /** Null until the pharmacy wrote anything: that is what rings. */
  firstReplyAt: string | null
  /** The newest one, after the prescription itself. */
  lastMessage: { /** Null for a photo without a word. */ body: string | null } | null
}

const THEIRS = `${COMMON}, customer_name, first_reply_at, pharmacy_unread, messages:prescription_messages(body, created_at)` as const
type TheirRow = CommonRow & Pick<RequestRow, 'customer_name' | 'first_reply_at' | 'pharmacy_unread'> & { messages: { body: string | null }[] }
const toRequest = (row: TheirRow): PrescriptionRequest => ({
  ...toCommon(row, row.pharmacy_unread),
  customerName: row.customer_name,
  firstReplyAt: row.first_reply_at,
  lastMessage: row.messages[0] ? { body: row.messages[0].body } : null,
})
/** Only the newest message comes along. */
const NEWEST = { referencedTable: 'messages' } as const

/** Those that wait for somebody, the oldest first. A page has those that are over, the newest first. */
export async function readPrescriptions(client: LaffaClient, storeId: string, page?: Page): Promise<PrescriptionRequest[]> {
  let request = client.from('prescription_requests').select(THEIRS).eq('store_id', storeId).in('status', page ? OVER : OPEN)
  if (page?.before) request = request.lt('created_at', page.before)
  const sorted = request.order('created_at', { ascending: !page }).order('created_at', { ...NEWEST, ascending: false }).limit(1, NEWEST)
  const { data } = await send(page ? sorted.limit(page.limit) : sorted)
  return (data ?? []).map(toRequest)
}

export async function readPrescription(client: LaffaClient, id: string): Promise<PrescriptionRequest | null> {
  const { data } = await send(client
      .from('prescription_requests')
      .select(THEIRS)
      .eq('id', id)
      .order('created_at', { ...NEWEST, ascending: false })
      .limit(1, NEWEST)
      .maybeSingle(),
  )
  return data && toRequest(data)
}

/**
 * `from` is the quote that it corrects, or null for the first one. `seen` is the time of the newest thing that the pharmacist saw:
 * a quote is no answer to what came after it.
 */
export async function quotePrescription(client: LaffaClient, id: string, { items, minutes, note }: PrescriptionQuote, from: string | null, seen: string | null): Promise<void> {
  if (seen !== null) await send(client.rpc('read_prescription_messages', { p_id: id, p_seen: seen }))
  await send(
    client.rpc('quote_prescription', {
      p_id: id, p_items: items, p_prep_minutes: minutes, ...(note !== null && { p_note: note }), ...(from !== null && { p_quoted_at: from }),
    }),
  )
}

export async function rejectPrescription(client: LaffaClient, id: string, reason: string): Promise<void> {
  await send(client.rpc('reject_prescription', { p_id: id, p_reason: reason }))
}
