import { AppError, type Database, type PrescriptionStatus } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import { isOnItsWay } from './my-orders'
import { isPrescriptionOpen, photosOf, prescriptionEnd, type PrescriptionItem, toPastItems, toPrescriptionItems } from './prescriptions'

// The customer and the pharmacy talk about a prescription until its order is over. Admins read it, and nobody else.

type Tables = Database['public']['Tables']
type Enums = Database['public']['Enums']
type RequestRow = Tables['prescription_requests']['Row']

export type ChatAuthor = Enums['chat_author']

/** One thing in a chat. The key stays the same from read to read. */
export type ChatEntry = { key: string; at: string } & (
  | { kind: 'sent'; photos: string[]; note: string | null }
  | { kind: 'message'; by: ChatAuthor; body: string | null; photo: string | null }
  | {
      kind: 'quote'
      items: PrescriptionItem[]
      prepMinutes: number
      note: string | null
      /** Only for the one that counts. */
      expiresAt: string | null
      state: 'open' | 'replaced' | 'accepted' | 'over'
    }
  | {
      kind: 'event'
      event: 'accepted' | 'declined' | 'rejected' | 'cancelled' | 'expired' | 'abandoned' | 'delivered' | 'orderClosed'
      reason: string | null
    }
  /** It was not sent. Only admins get these from the database. */
  | { kind: 'blocked'; by: ChatAuthor; body: string }
)

export type PrescriptionChat = {
  id: string
  /** Whether the two may write. */
  isOpen: boolean
  /** The oldest first. */
  entries: ChatEntry[]
  photosLeft: Record<ChatAuthor, number>
  /** To the area that it goes to. */
  deliveryCents: number
  /** The same as `chatVersion` of its prescription or order, unless one of the two was read before the other changed. */
  version: string
}

/** What a chat and the order around it both know. */
export const chatVersion = (work: { kind: 'order'; status: string } | { kind: 'prescription'; status: string; quotedAt: string | null }) =>
  work.kind === 'order' ? `order ${work.status}` : `${work.status} ${work.quotedAt ?? ''}`

/** The most that each side sends after the prescription itself. The database counts too. */
const MAX_PHOTOS = 3

const CHAT = `id, status, created_at, quoted_at, expires_at, closed_at, prep_minutes, customer_note, pharmacist_note, status_reason, delivery_fee_cents,
  images:prescription_images(image_path, position), items:prescription_quote_items(id, name, pieces, unit_price_cents, position),
  messages:prescription_messages(id, author, body, photo_path, created_at), past:prescription_past_quotes(quoted_at, items, prep_minutes, note),
  blocked:prescription_blocked_messages(id, author, body, created_at),
  order:orders(status, delivery_fee_cents, history:order_status_history(to_status, created_at))` as const

type ChatRow = Pick<
  RequestRow,
  | 'id' | 'status' | 'created_at' | 'quoted_at' | 'expires_at' | 'closed_at' | 'prep_minutes' | 'customer_note' | 'pharmacist_note'
  | 'status_reason' | 'delivery_fee_cents'
> & {
  images: Pick<Tables['prescription_images']['Row'], 'image_path' | 'position'>[]
  items: Pick<Tables['prescription_quote_items']['Row'], 'id' | 'name' | 'pieces' | 'unit_price_cents' | 'position'>[]
  messages: Pick<Tables['prescription_messages']['Row'], 'id' | 'author' | 'body' | 'photo_path' | 'created_at'>[]
  past: Pick<Tables['prescription_past_quotes']['Row'], 'quoted_at' | 'items' | 'prep_minutes' | 'note'>[]
  blocked: Pick<Tables['prescription_blocked_messages']['Row'], 'id' | 'author' | 'body' | 'created_at'>[]
  order: { status: Enums['order_status']; delivery_fee_cents: number; history: { to_status: Enums['order_status']; created_at: string }[] } | null
}

function toEntries(row: ChatRow): ChatEntry[] {
  const { status, order } = row
  const end = prescriptionEnd(status, row.quoted_at)
  const orderEnd = order && !isOnItsWay(order.status) ? order.history.find(({ to_status }) => to_status === order.status) : undefined
  const rest: ChatEntry[] = [
    ...row.messages.map((one): ChatEntry => ({ key: one.id, at: one.created_at, kind: 'message', by: one.author, body: one.body, photo: one.photo_path })),
    ...row.blocked.map((one): ChatEntry => ({ key: one.id, at: one.created_at, kind: 'blocked', by: one.author, body: one.body })),
    ...row.past.map((one): ChatEntry => ({
      key: one.quoted_at, at: one.quoted_at, kind: 'quote', items: toPastItems(one.items), prepMinutes: one.prep_minutes, note: one.note, expiresAt: null, state: 'replaced',
    })),
  ]
  if (row.quoted_at !== null) {
    const state = status === 'quoted' ? 'open' : status === 'accepted' ? 'accepted' : 'over'
    rest.push({
      key: row.quoted_at, at: row.quoted_at, kind: 'quote', items: toPrescriptionItems(row.items), prepMinutes: row.prep_minutes ?? 0, note: row.pharmacist_note,
      expiresAt: row.expires_at, state,
    })
  }
  if (end && row.closed_at !== null) rest.push({ key: 'end', at: row.closed_at, kind: 'event', event: end, reason: status === 'rejected' ? row.status_reason : null })
  if (order && orderEnd) {
    rest.push({ key: 'orderEnd', at: orderEnd.created_at, kind: 'event', event: order.status === 'delivered' ? 'delivered' : 'orderClosed', reason: null })
  }
  return [
    { key: 'sent', at: row.created_at, kind: 'sent', photos: photosOf(row.images), note: row.customer_note },
    // What came at the same time stays in the order above.
    ...rest.toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at)),
  ]
}

/** The database ends a chat that nobody goes on with. The clock of a phone may be wrong, so it is not asked. */
function isChatOpen({ status, order }: ChatRow) {
  if (status === 'accepted') return order !== null && order.status !== 'pending' && isOnItsWay(order.status)
  return isPrescriptionOpen(status)
}

export const CHAT_KEY = ['prescription-chat']
/** Realtime may lose its connection without noticing, and says nothing of what was not sent. */
const OFTEN = 15_000

/** Under the id of a prescription, which its order has as well. */
export function prescriptionChatQuery(client: LaffaClient, id: string) {
  return queryOptions({
    queryKey: [...CHAT_KEY, id],
    async queryFn(): Promise<PrescriptionChat> {
      const { data: row } = await send(client.from('prescription_requests').select(CHAT).eq('id', id).maybeSingle())
      if (!row) throw new AppError('prescription_not_found')
      const left = (author: ChatAuthor) => MAX_PHOTOS - row.messages.filter((one) => one.author === author && one.photo_path !== null).length
      return {
        id: row.id, isOpen: isChatOpen(row), entries: toEntries(row), photosLeft: { customer: left('customer'), pharmacy: left('pharmacy') },
        deliveryCents: row.order?.delivery_fee_cents ?? row.delivery_fee_cents,
        version: chatVersion(row.order ? { kind: 'order', status: row.order.status } : { kind: 'prescription', status: row.status, quotedAt: row.quoted_at }),
      }
    },
    refetchInterval: ({ state }) => (state.data?.isOpen ? OFTEN : false),
  })
}

export type NewMessage = {
  requestId: string
  /** From the page. The same one is never sent twice. */
  messageId: string
  body: string | null
  photo: string | null
  /** The time of the newest thing on the page. An answer of the pharmacy counts for what it has seen. */
  seen: string | null
}

/** Refused with contact_not_allowed for a phone number or a link, which admins see. Sending it again after a lost answer is safe. */
export async function sendChatMessage(client: LaffaClient, { requestId, messageId, body, photo, seen }: NewMessage): Promise<void> {
  const { data } = await send(
    client.rpc('send_prescription_message', {
      p_id: requestId, p_message_id: messageId, ...(body !== null && { p_body: body }), ...(photo !== null && { p_photo: photo }),
      ...(seen !== null && { p_seen: seen }),
    }),
  )
  if (data === 'blocked') throw new AppError('contact_not_allowed')
}

/** Whoever calls has seen everything up to this time. What came after it stays new. Not for admins, who leave no trace. */
export async function readChat(client: LaffaClient, requestId: string, seen: string): Promise<void> {
  await send(client.rpc('read_prescription_messages', { p_id: requestId, p_seen: seen }))
}

let watchers = 0

/** Calls back when something happens in one chat, and each time the connection is there again. Returns what ends it. */
export function watchPrescription(client: LaffaClient, requestId: string, onChange: () => void): () => void {
  // supabase-js gives the same channel for the same name, also one that the page before is still closing.
  watchers += 1
  const channel = client
    .channel(`prescription-${requestId}-${watchers}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prescription_requests', filter: `id=eq.${requestId}` }, onChange)
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') onChange()
    })
  return () => void client.removeChannel(channel)
}

// prettier
const DAY = 24 * 60 * 60_000
const A_MINUTE = 60_000

/**
 * How much the pharmacies wrote that the customer has not seen, for every page. It asks again only while more may come.
 * The client is asked for when it is needed: a server that renders the page has none.
 */
export function unreadChatsQuery(getClient: () => LaffaClient, userId: string) {
  return queryOptions({
    queryKey: ['my-orders', 'unread', userId],
    async queryFn(): Promise<{ unread: number; mayGrow: boolean }> {
      const { data } = await send(
        getClient()
          .from('prescription_requests')
          .select('status, customer_unread, order:orders(status)')
          .eq('customer_id', userId)
          // A chat may be older than that, as long as somebody waits in it.
          .or(`status.in.(pending,quoted),created_at.gte.${new Date(Date.now() - DAY).toISOString()}`),
      )
      const rows = data ?? []
      return {
        unread: rows.reduce((sum, row) => sum + row.customer_unread, 0),
        mayGrow: rows.some(({ status, order }) => isPrescriptionOpen(status) || (order !== null && isOnItsWay(order.status))),
      }
    },
    refetchInterval: ({ state }) => (state.data?.mayGrow ? A_MINUTE : false),
  })
}

// How the chats of a pharmacy end, for admins

export type ChatStats = { chats: number; orders: number; replySeconds: number | null; attempts: number }

export function pharmacyChatStatsQuery(client: LaffaClient, storeId: string) {
  return queryOptions({
    queryKey: [...CHAT_KEY, 'stats', storeId],
    async queryFn(): Promise<ChatStats> {
      const { data } = await send(client.rpc('admin_prescription_stats', { p_store_id: storeId }))
      const { chats, orders, reply_seconds, attempts } = (data ?? {}) as Record<string, unknown>
      const count = (value: unknown) => (typeof value === 'number' ? value : 0)
      return { chats: count(chats), orders: count(orders), replySeconds: typeof reply_seconds === 'number' ? reply_seconds : null, attempts: count(attempts) }
    },
  })
}

export const CHAT_FILTERS = ['all', 'orders', 'none', 'attempts'] as const
export type ChatFilter = (typeof CHAT_FILTERS)[number]

export type PharmacyChat = {
  id: string
  number: number
  status: PrescriptionStatus
  /** Once it is one. */
  orderStatus: Enums['order_status'] | null
  hasQuote: boolean
  customerName: string
  createdAt: string
  /** Who tried to send a phone number or a link. */
  triedBy: ChatAuthor[]
}

const ROW = 'id, number, status, quoted_at, customer_name, created_at, order:orders(status)' as const
const PAGE_SIZE = 20

/** The chats of the last 30 days, which are those that the numbers count, the newest first. */
export function pharmacyChatsQuery(client: LaffaClient, storeId: string, filter: ChatFilter) {
  return infiniteQueryOptions({
    queryKey: [...CHAT_KEY, 'list', storeId, filter],
    async queryFn({ pageParam }): Promise<PharmacyChat[]> {
      const from = client.from('prescription_requests')
      let request =
        filter === 'attempts'
          ? from.select(`${ROW}, blocked:prescription_blocked_messages!inner(author)`)
          : from.select(`${ROW}, blocked:prescription_blocked_messages(author)`)
      request = request.eq('store_id', storeId).gte('created_at', new Date(Date.now() - 30 * DAY).toISOString())
      if (filter === 'orders') request = request.eq('status', 'accepted')
      if (filter === 'none') request = request.neq('status', 'accepted')
      if (pageParam) request = request.lt('created_at', pageParam)
      const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map((row) => ({
        id: row.id,
        number: row.number,
        status: row.status,
        orderStatus: row.order?.status ?? null,
        hasQuote: row.quoted_at !== null,
        customerName: row.customer_name,
        createdAt: row.created_at,
        triedBy: [...new Set(row.blocked.map(({ author }) => author))].toSorted(),
      }))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}
