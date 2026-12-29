import { expect, test } from 'vitest'

import { chatAlert, orderAlert } from './order-alerts'
import type { OrderStatus } from './order-steps'

const NOW = Date.parse('2026-12-24T12:00:00Z')
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString()
const limits = { merchantMinutes: 10, driverMinutes: 10 }

test.each<[string, OrderStatus, number, number | null, object | null]>([
  ['a store has ten minutes', 'pending', 9.9, null, null],
  ['and then somebody has to call', 'pending', 10, null, { kind: 'noAnswer', minutes: 10 }],
  ['it says how long', 'pending', 11.5, null, { kind: 'noAnswer', minutes: 11 }],
  ['a driver has ten minutes from the offer', 'accepted', 60, 3, null],
  ['however old the order is', 'accepted', 60, 14, { kind: 'noDriver', minutes: 14 }],
  ['it was taken between two reads', 'accepted', 60, null, null],
  ['with a driver nobody waits', 'driver_assigned', 60, null, null],
  ['nor on its way', 'picked_up', 60, null, null],
  ['nor when it is over', 'cancelled', 60, null, null],
])('%s: %s', (_, status, created, offered, expected) => {
  expect(orderAlert({ status, createdAt: ago(created), offeredAt: offered === null ? null : ago(offered) }, limits, NOW)).toEqual(expected)
})

test('each side has its own limit', () => {
  const order = { status: 'pending' as const, createdAt: ago(12), offeredAt: null }
  expect(orderAlert(order, { merchantMinutes: 15, driverMinutes: 5 }, NOW)).toBeNull()
  expect(orderAlert({ ...order, status: 'accepted', offeredAt: ago(6) }, { merchantMinutes: 15, driverMinutes: 5 }, NOW)).toEqual({ kind: 'noDriver', minutes: 6 })
})

test.each<[string, Parameters<typeof chatAlert>[0], object | null]>([
  ['a pharmacy has ten minutes for a prescription', { status: 'pending', waitingSince: ago(9.9), firstReplyAt: null, lastMessageAt: ago(9.9) }, null],
  ['and then somebody has to call', { status: 'pending', waitingSince: ago(10), firstReplyAt: null, lastMessageAt: ago(10) }, { kind: 'late', minutes: 10 }],
  ['the same for every message after it', { status: 'pending', waitingSince: ago(14), firstReplyAt: ago(50), lastMessageAt: ago(1) }, { kind: 'late', minutes: 14 }],
  ['also after a quote', { status: 'quoted', waitingSince: ago(14), firstReplyAt: ago(50), lastMessageAt: ago(14) }, { kind: 'late', minutes: 14 }],
  ['a quote waits for the customer', { status: 'quoted', waitingSince: null, firstReplyAt: ago(50), lastMessageAt: ago(50) }, null],
  ['a pharmacy that answered may still write its quote', { status: 'pending', waitingSince: null, firstReplyAt: ago(29), lastMessageAt: ago(29) }, null],
  ['but not for ever', { status: 'pending', waitingSince: null, firstReplyAt: ago(50), lastMessageAt: ago(30) }, { kind: 'stalled', minutes: 30 }],
  ['an order needs no answer in the chat', { status: 'accepted', waitingSince: ago(60), firstReplyAt: ago(60), lastMessageAt: ago(60) }, null],
  ['nor does what is over', { status: 'expired', waitingSince: null, firstReplyAt: ago(60), lastMessageAt: ago(60) }, null],
])('chat: %s', (_, chat, expected) => expect(chatAlert(chat, limits, NOW)).toEqual(expected))
