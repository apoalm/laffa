import { describe, expect, it, test } from 'vitest'

import { orderSteps, type OrderStatus } from './order-steps'

const at = (minute: number) => `2026-12-24T12:${String(minute).padStart(2, '0')}:00Z`
const history = (...statuses: OrderStatus[]) => statuses.map((status, index) => ({ status, at: at(index) }))
const read = (status: OrderStatus, ...before: OrderStatus[]) =>
  orderSteps(status, history(...before, status)).map(({ step, state }) => `${step} ${state}`)

describe('the steps of an order', () => {
  test.each<[OrderStatus, OrderStatus[], string[]]>([
    ['pending', [], ['sent now', 'preparing todo', 'driver todo', 'pickedUp todo', 'delivered todo']],
    ['accepted', ['pending'], ['sent done', 'preparing now', 'driver todo', 'pickedUp todo', 'delivered todo']],
    ['driver_assigned', ['pending', 'accepted'], ['sent done', 'preparing done', 'driver now', 'pickedUp todo', 'delivered todo']],
    ['picked_up', ['pending', 'accepted', 'driver_assigned'], ['sent done', 'preparing done', 'driver done', 'pickedUp now', 'delivered todo']],
    [
      'delivered', ['pending', 'accepted', 'driver_assigned', 'picked_up'],
      ['sent done', 'preparing done', 'driver done', 'pickedUp done', 'delivered done'],
    ],
    // Nothing comes after these.
    ['rejected', ['pending'], ['sent done', 'rejected fail']],
    ['cancelled', ['pending'], ['sent done', 'cancelled fail']],
    ['cancelled', ['pending', 'accepted', 'driver_assigned'], ['sent done', 'preparing done', 'driver done', 'cancelled fail']],
    ['failed', ['pending', 'accepted', 'driver_assigned', 'picked_up'], ['sent done', 'preparing done', 'driver done', 'pickedUp done', 'failed fail']],
  ])('%s after %j', (status, before, steps) => expect(read(status, ...before)).toEqual(steps))

  it('says when each of them was', () => {
    expect(orderSteps('driver_assigned', history('pending', 'accepted', 'driver_assigned')).map((one) => one.at)).toEqual([at(0), at(1), at(2), null, null])
  })

  it('shows a driver once after an admin gave the order to the next one, with the time of the last', () => {
    const steps = orderSteps('driver_assigned', history('pending', 'accepted', 'driver_assigned', 'accepted', 'driver_assigned'))
    // The store still prepares it since it accepted.
    expect(steps.map((one) => one.at)).toEqual([at(0), at(1), at(4), null, null])
  })

  it('forgets a driver that the order does not have any more', () => {
    const back = history('pending', 'accepted', 'driver_assigned', 'accepted')
    expect(orderSteps('accepted', back).map(({ state, at: time }) => [state, time])).toEqual([
      ['done', at(0)], ['now', at(1)], ['todo', null], ['todo', null], ['todo', null],
    ])
    expect(orderSteps('cancelled', [...back, { status: 'cancelled', at: at(4) }]).map(({ step }) => step)).toEqual(['sent', 'preparing', 'cancelled'])
  })
})
