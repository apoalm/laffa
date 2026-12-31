import { describe, expect, it, test } from 'vitest'

import { bookableDays, DAY_PERIODS, dayName, isVisitOver, openPeriods, periodEnd, periodStart, serviceSteps } from './crafts'

describe('the parts of a day', () => {
  // The same as in 42_craft_requests.test.sql.
  test.each([
    ['2027-01-10', 'morning', '2027-01-10T07:00:00.000Z', '2027-01-10T10:00:00.000Z'],
    ['2027-01-10', 'afternoon', '2027-01-10T10:00:00.000Z', '2027-01-10T15:00:00.000Z'],
    ['2027-01-10', 'evening', '2027-01-10T15:00:00.000Z', '2027-01-10T20:00:00.000Z'],
    ['2027-07-10', 'morning', '2027-07-10T06:00:00.000Z', '2027-07-10T09:00:00.000Z'],
  ] as const)('%s %s', (day, period, start, end) => {
    expect(periodStart(day, period)).toBe(start)
    expect(periodEnd(day, period)).toBe(end)
  })

  it('follow each other', () => {
    expect(DAY_PERIODS).toEqual({ morning: { from: 9, to: 12 }, afternoon: { from: 12, to: 17 }, evening: { from: 17, to: 22 } })
  })
})

describe('the name of a day', () => {
  // In Cairo it is a Thursday, the 31st of December, just after midnight.
  const now = Date.parse('2026-12-30T22:30:00Z')
  test.each([
    ['2026-12-31', 'craft.day.today'],
    ['2027-01-01', 'craft.day.tomorrow'],
    ['2027-01-02', 'days.6'],
    ['2027-01-03', 'days.0'],
    ['2027-01-06', 'days.3'],
    // From here on it could be one of two, and a day that is over never has a name.
    ['2027-01-07', null],
    ['2026-12-30', null],
  ])('%s is %s', (day, name) => expect(dayName(day, now)).toBe(name))
})

describe('what can be booked', () => {
  // In Cairo it is the 30th of December, a quarter past eleven in the morning.
  const now = Date.parse('2026-12-30T09:15:00Z')

  it('offers seven days, today first', () => {
    expect(bookableDays(now)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
    // Late in the evening in London it is tomorrow in Cairo.
    expect(bookableDays(Date.parse('2026-12-30T22:30:00Z'))[0]).toBe('2026-12-31')
  })

  it('leaves out a part of today that has begun', () => {
    expect(openPeriods('2026-12-30', now)).toEqual(['afternoon', 'evening'])
    expect(openPeriods('2026-12-30', Date.parse('2026-12-30T10:00:00Z'))).toEqual(['evening'])
    expect(openPeriods('2026-12-30', Date.parse('2026-12-30T15:00:00Z'))).toEqual([])
    expect(openPeriods('2026-12-31', now)).toEqual(['morning', 'afternoon', 'evening'])
  })

  it('leaves out today once nothing of it is left', () => {
    expect(bookableDays(Date.parse('2026-12-30T15:00:00Z'))).toEqual(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
  })
})

describe('the steps of a request', () => {
  const at = (minute: number) => `2026-12-30T10:${String(minute).padStart(2, '0')}:00Z`
  const way = [{ status: 'pending', at: at(0) }, { status: 'accepted', at: at(5) }, { status: 'quoted', at: at(30) }, { status: 'approved', at: at(40) }, { status: 'completed', at: at(59) }] as const
  const look = (...args: Parameters<typeof serviceSteps>) => serviceSteps(...args).map(({ step, state, at: time }) => `${step} ${state}${time ? ` ${time.slice(14, 16)}` : ''}`)

  test.each([
    ['pending', 1, ['search now', 'accepted todo', 'quote todo', 'work todo', 'done todo']],
    ['accepted', 2, ['search done', 'accepted now 05', 'quote todo', 'work todo', 'done todo']],
    ['quoted', 3, ['search done', 'accepted done 05', 'quote now 30', 'work todo', 'done todo']],
    ['approved', 4, ['search done', 'accepted done 05', 'quote done 30', 'work now 40', 'done todo']],
    ['completed', 5, ['search done', 'accepted done 05', 'quote done 30', 'work done 40', 'done done 59']],
  ] as const)('%s', (status, count, expected) => {
    expect(look(status, way.slice(0, count))).toEqual(expected)
  })

  it('stops at a price that was declined', () => {
    expect(look('rejected_after_quote', [...way.slice(0, 3), { status: 'rejected_after_quote', at: at(35) }])).toEqual([
      'search done', 'accepted done 05', 'quote fail 35', 'work todo', 'done todo',
    ])
  })

  it('has none once it was called off', () => {
    expect(look('cancelled', [way[0], { status: 'cancelled', at: at(3) }])).toEqual([])
  })

  it('forgets the craftsman who gave it back', () => {
    const again = [way[0], way[1], { status: 'pending', at: at(20) }] as const
    expect(look('pending', again)).toEqual(['search now', 'accepted todo', 'quote todo', 'work todo', 'done todo'])
    expect(look('accepted', [...again, { status: 'accepted', at: at(25) }])[1]).toBe('accepted now 25')
  })
})

test('a visit is over with the last moment of its hours, and "now" never is', () => {
  const visit = { on: '2026-12-24', period: 'morning' } as const
  // Noon in Cairo.
  expect(isVisitOver(visit, Date.parse('2026-12-24T09:59:59Z'))).toBe(false)
  expect(isVisitOver(visit, Date.parse('2026-12-24T10:00:00Z'))).toBe(true)
  expect(isVisitOver({ on: null, period: null }, Date.parse('2030-01-01T00:00:00Z'))).toBe(false)
})
