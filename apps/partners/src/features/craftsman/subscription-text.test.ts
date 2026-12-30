import { cairoDayOf } from '@laffa/shared'
import { describe, expect, test } from 'vitest'

import { daysLeft, lastDayOf } from './subscription-text'

const ending = (endsAt: string) => ({ status: 'active' as const, endsAt, renews: true, priceCents: 10_000 })

describe('the end of a subscription', () => {
  // It ends at the first moment of a day in Cairo, which is not always the same hour in UTC.
  test.each([
    ['in winter', '2027-03-25T22:00:00Z', '2027-03-25'],
    ['in summer', '2027-06-25T21:00:00Z', '2027-06-25'],
    ['on the day when the clocks go forward, which begins at one', '2027-04-29T22:00:00Z', '2027-04-29'],
    ['on the day after they went back', '2027-10-29T22:00:00Z', '2027-10-29'],
  ])('%s: the last day is the one before', (_, endsAt, last) => expect(cairoDayOf(lastDayOf(ending(endsAt)))).toBe(last))

  test.each([
    // The first and the last moment of a day in Cairo.
    ['2027-03-21T22:00:00Z', 4],
    ['2027-03-22T21:59:59Z', 4],
    ['2027-03-22T22:00:00Z', 3],
    ['2027-03-24T22:00:00Z', 1],
    ['2027-03-25T21:59:59Z', 1],
    ['2027-03-25T22:00:00Z', 0],
  ])('at %s there are %i days left', (now, days) => expect(daysLeft(ending('2027-03-25T22:00:00Z'), Date.parse(now)) === days).toBe(true))
})
