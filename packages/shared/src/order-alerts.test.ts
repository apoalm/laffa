import { expect, test } from 'vitest'

import { cairoDayOf } from './dates'
import { chatAlert, orderAlert, serviceAlert } from './order-alerts'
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
  expect(orderAlert({ status, createdAt: ago(created), offeredAt: offered === null ? null : ago(offered), isDriverSuspended: false, isStoreSuspended: false }, limits, NOW)).toEqual(expected)
})

test.each<[string, OrderStatus, object | null]>([
  ['before the store is paid', 'driver_assigned', { kind: 'driverSuspended' }],
  ['and with the order in their hands', 'picked_up', { kind: 'driverSuspended' }],
  ['but not once it arrived', 'delivered', null],
  ['nor when it came back', 'failed', null],
])('a suspended driver cannot see it any more, %s: %s', (_, status, expected) => {
  expect(orderAlert({ status, createdAt: ago(5), offeredAt: null, isDriverSuspended: true, isStoreSuspended: false }, limits, NOW)).toEqual(expected)
})

test.each<[string, OrderStatus, number | null, boolean, object | null]>([
  ['it cannot answer, so nobody waits for that', 'pending', null, false, { kind: 'storeSuspended' }],
  ['nobody can say whether it prepares the order', 'accepted', 3, false, { kind: 'storeSuspended' }],
  ['also with a driver on the way', 'driver_assigned', null, false, { kind: 'storeSuspended' }],
  ['a driver is missing first, and the store is next', 'accepted', 14, false, { kind: 'noDriver', minutes: 14 }],
  ['so is one who cannot see it either', 'driver_assigned', null, true, { kind: 'driverSuspended' }],
  ['its part is done', 'picked_up', null, false, null],
  ['and it is over', 'cancelled', null, false, null],
])('a suspended store: %s: %s', (_, status, offered, isDriverSuspended, expected) => {
  const order = { status, createdAt: ago(60), offeredAt: offered === null ? null : ago(offered), isDriverSuspended, isStoreSuspended: true }
  expect(orderAlert(order, limits, NOW)).toEqual(expected)
})

test('each side has its own limit', () => {
  const order = { status: 'pending' as const, createdAt: ago(12), offeredAt: null, isDriverSuspended: false, isStoreSuspended: false }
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

const job = { status: 'pending', timing: 'now', on: null, period: null, offeredAt: ago(30), acceptedAt: null, isCraftsmanSuspended: false } as const
// NOW and a day in Cairo: what is for yesterday, for today and for tomorrow.
const dayFrom = (days: number) => cairoDayOf(new Date(NOW + days * 86_400_000).toISOString())
test.each<[string, Parameters<typeof serviceAlert>[0], object | null]>([
  ['nobody took it in time', job, { kind: 'noCraftsman', minutes: 30 }],
  ['a minute earlier', { ...job, offeredAt: ago(29) }, null],
  ['nor for tomorrow', { ...job, timing: 'scheduled', on: dayFrom(1), period: 'morning' }, { kind: 'noCraftsman', minutes: 30 }],
  ['its time is over', { ...job, timing: 'scheduled', on: dayFrom(-1), period: 'evening', offeredAt: ago(3000) }, { kind: 'timePassed', day: dayFrom(-1) }],
  ['with a craftsman since today', { ...job, status: 'accepted', offeredAt: null, acceptedAt: ago(1) }, null],
  ['with a craftsman since yesterday', { ...job, status: 'approved', offeredAt: null, acceptedAt: ago(1440) }, { kind: 'stillOpen', day: dayFrom(-1) }],
  ['for tomorrow, taken yesterday', { ...job, status: 'accepted', timing: 'scheduled', on: dayFrom(1), period: 'morning', offeredAt: null, acceptedAt: ago(1440) }, null],
  ['for yesterday, and the customer has not answered', { ...job, status: 'quoted', timing: 'scheduled', on: dayFrom(-1), period: 'morning', offeredAt: null, acceptedAt: ago(3000) }, { kind: 'stillOpen', day: dayFrom(-1) }],
  ['done', { ...job, status: 'completed', offeredAt: null, acceptedAt: ago(5000) }, null],
  ['its craftsman was suspended, days before the visit', { ...job, status: 'accepted', timing: 'scheduled', on: dayFrom(4), period: 'morning', offeredAt: null, acceptedAt: ago(5), isCraftsmanSuspended: true }, { kind: 'suspended' }],
  ['the same while the work goes on', { ...job, status: 'approved', offeredAt: null, acceptedAt: ago(5), isCraftsmanSuspended: true }, { kind: 'suspended' }],
  ['and nobody minds once it is done', { ...job, status: 'completed', offeredAt: null, acceptedAt: ago(5), isCraftsmanSuspended: true }, null],
])('craftsman: %s', (_, work, expected) => expect(serviceAlert(work, { craftsmanMinutes: 30 }, NOW)).toEqual(expected))
