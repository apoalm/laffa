import { describe, expect, it, test } from 'vitest'

import { orderSteps } from './order-steps'
import { prescriptionSteps, quotedOrderSteps } from './prescription-steps'

const at = (minute: number) => `2026-12-24T12:${String(minute).padStart(2, '0')}:00Z`
const times = { createdAt: at(14), quotedAt: at(20), closedAt: at(31) }
const lines = (steps: readonly { step: string; state: string; at: string | null }[]) => steps.map((one) => [one.step, one.state, one.at])

describe('the steps of a prescription', () => {
  it('waits for the pharmacy, with all that comes after', () => {
    expect(lines(prescriptionSteps('pending', { ...times, quotedAt: null, closedAt: null }))).toEqual([
      ['sent', 'done', at(14)], ['reviewing', 'now', null], ['quote', 'todo', null], ['preparing', 'todo', null], ['courier', 'todo', null], ['delivered', 'todo', null],
    ])
  })

  it('waits for the customer', () => {
    expect(lines(prescriptionSteps('quoted', { ...times, closedAt: null })).slice(0, 4)).toEqual([
      ['sent', 'done', at(14)], ['reviewed', 'done', at(20)], ['quote', 'now', null], ['preparing', 'todo', null],
    ])
  })

  test.each([
    ['declined', [['sent', 'done', at(14)], ['reviewed', 'done', at(20)], ['declined', 'over', at(31)]]],
    ['expired', [['sent', 'done', at(14)], ['reviewed', 'done', at(20)], ['expired', 'over', at(31)]]],
  ] as const)('%s after the quote', (status, steps) => expect(lines(prescriptionSteps(status, times))).toEqual(steps))

  it('has another name for a chat that stopped without a quote', () =>
    expect(lines(prescriptionSteps('expired', { ...times, quotedAt: null }))).toEqual([['sent', 'done', at(14)], ['abandoned', 'over', at(31)]]))

  test.each([['rejected', 'fail'], ['cancelled', 'over']] as const)('%s before the quote', (status, state) => {
    expect(lines(prescriptionSteps(status, { ...times, quotedAt: null }))).toEqual([['sent', 'done', at(14)], [status, state, at(31)]])
  })
})

describe('the steps of an order that began as one', () => {
  const history = (...statuses: ('pending' | 'accepted' | 'driver_assigned' | 'picked_up' | 'delivered' | 'cancelled')[]) =>
    statuses.map((status, index) => ({ status, at: at(31 + index) }))
  const read = (...statuses: Parameters<typeof history>) => lines(quotedOrderSteps(orderSteps(statuses.at(-1)!, history(...statuses)), times))
  const before = [['sent', 'done', at(14)], ['reviewed', 'done', at(20)], ['accepted', 'done', at(31)]]

  it('goes on from the quote', () => {
    expect(read('pending', 'accepted')).toEqual([...before, ['preparing', 'now', at(32)], ['courier', 'todo', null], ['delivered', 'todo', null]])
  })

  it('has one step for the courier', () => {
    expect(read('pending', 'accepted', 'driver_assigned').slice(3)).toEqual([['preparing', 'done', at(32)], ['courier', 'now', at(33)], ['delivered', 'todo', null]])
    expect(read('pending', 'accepted', 'driver_assigned', 'picked_up').slice(4)).toEqual([['courier', 'now', at(33)], ['delivered', 'todo', null]])
    expect(read('pending', 'accepted', 'driver_assigned', 'picked_up', 'delivered').slice(4)).toEqual([['courier', 'done', at(33)], ['delivered', 'done', at(35)]])
  })

  it('may end early', () => {
    expect(read('pending', 'accepted', 'cancelled').slice(3)).toEqual([['preparing', 'done', at(32)], ['cancelled', 'fail', at(33)]])
  })
})
