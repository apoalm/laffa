import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, test, vi } from 'vitest'

import type { LaffaClient } from './client'
import {
  type ChatEntry, pharmacyChatsQuery, pharmacyChatStatsQuery, type PrescriptionChat, prescriptionChatQuery, readChat, sendChatMessage, unreadChatsQuery, watchPrescription,
} from './prescription-chat'
import { createStubClient } from './stub-client'

const ID = '00000000-0000-4000-a000-000000000001'
const at = (minute: number) => `2026-12-24T12:${String(minute).padStart(2, '0')}:00Z`
const item = (id: number, name: string, unit_price_cents: number | null) => ({ id, name, pieces: 1, unit_price_cents, position: id })
const row = (more: object = {}) => ({
  id: ID, status: 'pending', created_at: at(14), quoted_at: null, expires_at: null, closed_at: null, closes_at: null, prep_minutes: null, customer_note: 'علبة واحدة', pharmacist_note: null,
  status_reason: null, images: [{ image_path: 'prescription/2.webp', position: 2 }, { image_path: 'prescription/1.webp', position: 1 }], items: [], messages: [], past: [], blocked: [],
  delivery_fee_cents: 1500, order: null, ...more,
})
const quoted = (more: object = {}) => row({ status: 'quoted', quoted_at: at(23), expires_at: '2999-01-01T00:00:00Z', prep_minutes: 20, items: [item(1, 'Augmentin', 18_500)], ...more })
const read = <T>(query: { queryKey: readonly unknown[] }) => new QueryClient({ defaultOptions: { queries: { retry: false } } }).fetchQuery(query as never) as Promise<T>
const chatOf = (body: object | null) => read<PrescriptionChat>(prescriptionChatQuery(createStubClient({ body: body ? [body] : [] }).client, ID))
const line = (entry: ChatEntry) => [entry.kind, 'event' in entry ? entry.event : 'by' in entry ? entry.by : 'state' in entry ? entry.state : null, entry.at.slice(14, 16)]

describe('a chat', () => {
  it('begins with the prescription, also before anybody wrote', async () => {
    await expect(chatOf(row())).resolves.toEqual({
      id: ID, isOpen: true, photosLeft: { customer: 3, pharmacy: 3 }, deliveryCents: 1500, version: 'pending ',
      entries: [{ key: 'sent', at: at(14), kind: 'sent', photos: ['prescription/1.webp', 'prescription/2.webp'], note: 'علبة واحدة' }],
    })
  })

  it('has everything in its order, whatever table it comes from', async () => {
    const chat = await chatOf(quoted({
      status: 'accepted', closed_at: at(31),
      messages: [
        { id: 'm3', author: 'customer', body: 'شيل Otrivin', photo_path: null, created_at: at(22) }, { id: 'm1', author: 'pharmacy', body: null, photo_path: 'prescription/box.webp', created_at: at(17) },
        { id: 'm4', author: 'pharmacy', body: 'بجهزه', photo_path: null, created_at: at(32) },
      ],
      past: [{ quoted_at: at(20), items: [{ name: 'Augmentin', pieces: 2, price_cents: 18_500 }, { name: 'Brufen', pieces: 1, price_cents: null }], prep_minutes: 15, note: 'x' }],
      blocked: [{ id: 'b1', author: 'pharmacy', body: '01012345678', created_at: at(18) }],
      order: { status: 'delivered', delivery_fee_cents: 2500, history: [{ to_status: 'pending', created_at: at(31) }, { to_status: 'accepted', created_at: at(31) }, { to_status: 'delivered', created_at: at(55) }] },
    }))
    expect(chat.entries.map(line)).toEqual([
      ['sent', null, '14'], ['message', 'pharmacy', '17'], ['blocked', 'pharmacy', '18'], ['quote', 'replaced', '20'], ['message', 'customer', '22'], ['quote', 'accepted', '23'],
      ['event', 'accepted', '31'], ['message', 'pharmacy', '32'], ['event', 'delivered', '55'],
    ])
    expect(chat.entries[3]).toMatchObject({ prepMinutes: 15, note: 'x', items: [{ name: 'Augmentin', pieces: 2, unitCents: 18_500 }, { name: 'Brufen', unitCents: null }] })
    expect(chat).toMatchObject({ isOpen: false, photosLeft: { customer: 3, pharmacy: 2 }, deliveryCents: 2500, version: 'order delivered' })
    expect(new Set(chat.entries.map(({ key }) => key)).size).toBe(chat.entries.length)
  })

  test.each([
    ['a quote that stands', quoted({ closes_at: '2999-01-01T00:00:00Z' }), true, ['quote', 'open', '23']],
    ['a price that ran out while the customer waits', quoted({ expires_at: at(24) }), true, ['quote', 'open', '23']],
    ['a chat whose time is over, until the database says so', quoted({ expires_at: at(24), closes_at: at(24) }), true, ['quote', 'open', '23']],
    ['a quote that nobody answered', quoted({ status: 'expired', closed_at: at(50) }), false, ['event', 'expired', '50']],
    ['a chat without a quote that stopped', row({ status: 'expired', closed_at: at(50) }), false, ['event', 'abandoned', '50']],
    ['a pharmacy that said no', row({ status: 'rejected', closed_at: at(50), status_reason: 'مش متوفر' }), false, ['event', 'rejected', '50']],
    ['an order on its way', quoted({ status: 'accepted', closed_at: at(31), order: { status: 'picked_up', history: [] } }), true, ['event', 'accepted', '31']],
    ['an order that failed', quoted({ status: 'accepted', closed_at: at(31), order: { status: 'failed', history: [{ to_status: 'failed', created_at: at(59) }] } }), false, ['event', 'orderClosed', '59']],
  ])('%s', async (_, body, isOpen, last) => {
    const chat = await chatOf(body)
    expect(chat.isOpen).toBe(isOpen)
    expect(line(chat.entries.at(-1)!)).toEqual(last)
  })

  it('says why the pharmacy said no', async () => {
    expect((await chatOf(row({ status: 'rejected', closed_at: at(50), status_reason: 'مش متوفر' }))).entries.at(-1)).toMatchObject({ reason: 'مش متوفر' })
  })

  it('is not there for others', async () => {
    await expect(chatOf(null)).rejects.toMatchObject({ code: 'prescription_not_found' })
  })

  it('asks again only while something may come', () => {
    const interval = prescriptionChatQuery(createStubClient().client, ID).refetchInterval as unknown as (query: unknown) => unknown
    expect([true, false].map((isOpen) => interval({ state: { data: { isOpen } } }))).toEqual([15_000, false])
  })
})

describe('writing', () => {
  it('sends words, a photo or both, under the name that the page gave', async () => {
    const { client, calls } = createStubClient({ body: 'sent' })
    await sendChatMessage(client, { requestId: ID, messageId: 'm', body: 'أهلا', photo: null, seen: null })
    await sendChatMessage(client, { requestId: ID, messageId: 'n', body: null, photo: 'prescription/a.webp', seen: at(20) })
    expect(calls.map(({ path, body }) => [path, body])).toEqual([
      ['rpc/send_prescription_message', { p_id: ID, p_message_id: 'm', p_body: 'أهلا' }],
      ['rpc/send_prescription_message', { p_id: ID, p_message_id: 'n', p_photo: 'prescription/a.webp', p_seen: at(20) }],
    ])
  })

  it('never says that a message went when it did not', async () => {
    const send = (reply: object) => sendChatMessage(createStubClient(reply).client, { requestId: ID, messageId: 'm', body: '01012345678', photo: null, seen: null })
    await expect(send({ body: 'blocked' })).rejects.toMatchObject({ code: 'contact_not_allowed' })
    await expect(send({ status: 400, body: { code: 'P0001', message: 'chat_closed' } })).rejects.toMatchObject({ code: 'chat_closed' })
    await expect(send({ status: 503, body: {} })).rejects.toMatchObject({ code: 'network' })
  })

  it('says that all was seen', async () => {
    const { client, calls } = createStubClient({ status: 204 })
    await readChat(client, ID, at(20))
    expect(calls[0]).toMatchObject({ path: 'rpc/read_prescription_messages', body: { p_id: ID, p_seen: at(20) } })
  })

  it('hears of one chat only', () => {
    const channel = { on: vi.fn(() => channel), subscribe: vi.fn((tell: (status: string) => void) => (tell('SUBSCRIBED'), channel)) }
    const removeChannel = vi.fn()
    const onChange = vi.fn()
    const stop = watchPrescription({ channel: () => channel, removeChannel } as unknown as LaffaClient, ID, onChange)
    expect(channel.on).toHaveBeenCalledWith('postgres_changes', { event: '*', schema: 'public', table: 'prescription_requests', filter: `id=eq.${ID}` }, onChange)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
    expect(removeChannel).toHaveBeenCalledWith(channel)
  })
})

it('counts what a customer has not seen, and goes on only while there is a prescription', async () => {
  const unread = (body: object[]) => read(unreadChatsQuery(() => createStubClient({ body }).client, 'user-1'))
  await expect(unread([{ status: 'quoted', customer_unread: 2, order: null }, { status: 'expired', customer_unread: 1, order: null }])).resolves.toEqual({ unread: 3, mayGrow: true })
  await expect(unread([{ status: 'declined', customer_unread: 0, order: null }])).resolves.toEqual({ unread: 0, mayGrow: false })
  await expect(unread([{ status: 'accepted', customer_unread: 1, order: { status: 'picked_up' } }])).resolves.toEqual({ unread: 1, mayGrow: true })
  await expect(unread([{ status: 'accepted', customer_unread: 0, order: { status: 'delivered' } }])).resolves.toEqual({ unread: 0, mayGrow: false })
  await expect(unread([])).resolves.toEqual({ unread: 0, mayGrow: false })
  const interval = unreadChatsQuery(() => createStubClient().client, 'user-1').refetchInterval as unknown as (query: unknown) => unknown
  expect([true, false].map((mayGrow) => interval({ state: { data: { mayGrow } } }))).toEqual([60_000, false])
})

describe('the chats of a pharmacy', () => {
  it('has numbers', async () => {
    const stats = (body: object) => read(pharmacyChatStatsQuery(createStubClient({ body }).client, 'p1'))
    await expect(stats({ chats: 50, orders: 38, reply_seconds: 240, attempts: 3 })).resolves.toEqual({ chats: 50, orders: 38, replySeconds: 240, attempts: 3 })
    await expect(stats({ chats: 0, orders: 0, reply_seconds: null, attempts: 0 })).resolves.toEqual({ chats: 0, orders: 0, replySeconds: null, attempts: 0 })
  })

  it('has a list that is filtered in the database', async () => {
    const body = [{
      id: ID, number: 1042, status: 'accepted', quoted_at: 'x', customer_name: 'منى', created_at: at(14), order: { status: 'delivered' }, blocked: [{ author: 'pharmacy' }, { author: 'customer' }, { author: 'pharmacy' }],
    }]
    const list = async (filter: 'all' | 'orders' | 'none' | 'attempts') => {
      const { client, calls } = createStubClient({ body })
      const { pages } = await new QueryClient().fetchInfiniteQuery(pharmacyChatsQuery(client, 'p1', filter))
      return { rows: pages.flat(), query: calls[0]!.query }
    }
    const all = await list('all')
    expect(all.rows).toEqual([{ id: ID, number: 1042, status: 'accepted', orderStatus: 'delivered', hasQuote: true, customerName: 'منى', createdAt: at(14), triedBy: ['customer', 'pharmacy'] }])
    expect(all.query).toMatchObject({ store_id: 'eq.p1', created_at: expect.stringMatching(/^gte\./) })
    expect(all.query.status).toBeUndefined()
    expect((await list('orders')).query.status).toBe('eq.accepted')
    expect((await list('none')).query.status).toBe('neq.accepted')
    expect((await list('attempts')).query.select).toContain('!inner')
    expect(all.query.select).not.toContain('!inner')
  })
})
