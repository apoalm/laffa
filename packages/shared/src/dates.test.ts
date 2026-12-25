import { describe, expect, it, test } from 'vitest'

import { cairoDayEnd, cairoDayOf, cairoDayStart, cairoLastDayOf, formatDate, formatDateTime, monthsAfter, timeAgo } from './dates'

describe('days in Cairo', () => {
  test.each([
    ['2026-12-24', '2026-12-23T22:00:00.000Z'],
    // Summer time.
    ['2027-07-01', '2027-06-30T21:00:00.000Z'],
    // The clock jumps over midnight, so this day starts at one.
    ['2027-04-30', '2027-04-29T22:00:00.000Z'],
  ])('%s starts at %s', (day, start) => expect(cairoDayStart(day)).toBe(start))

  it('ends a day where the next one starts', () => {
    expect(cairoDayEnd('2026-12-31')).toBe('2026-12-31T22:00:00.000Z')
    expect(cairoDayEnd('2027-02-28')).toBe('2027-02-28T22:00:00.000Z')
  })

  it('finds the day again', () => {
    expect(cairoDayOf('2026-12-23T22:00:00+00:00')).toBe('2026-12-24')
    expect(cairoDayOf('2026-12-23T21:59:59+00:00')).toBe('2026-12-23')
    for (const day of ['2027-02-24', '2027-04-29', '2027-04-30', '2026-12-31']) {
      expect(cairoLastDayOf(cairoDayEnd(day))).toBe(day)
    }
  })
})

// As private.free_period_end() counts them in the database.
test.each([
  ['2026-12-24T10:00:00Z', 2, '2027-02-24'],
  ['2026-12-31T10:00:00Z', 2, '2027-02-28'],
  // Already the next day in Cairo.
  ['2026-12-24T22:30:00Z', 1, '2027-01-25'],
])('%s and %i months is %s', (iso, months, day) => expect(cairoDayOf(monthsAfter(iso, months))).toBe(day))

describe('formatDate', () => {
  it('writes the day in Cairo, with Latin digits in both languages', () => {
    expect(formatDate('2027-02-23T22:30:00Z', 'ar')).toBe('24 فبراير 2027')
    expect(formatDate('2027-02-23T22:30:00Z', 'en')).toBe('24 Feb 2027')
  })

  it('writes the time too', () => {
    expect(formatDateTime('2026-12-24T12:10:00Z', 'ar')).toBe('24 ديسمبر 2026، 2:10 م')
    expect(formatDateTime('2026-12-24T07:05:00Z', 'en')).toBe('24 Dec 2026, 9:05 AM')
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-12-24T12:00:00Z')
  test.each([
    ['2026-12-24T12:00:30Z', { unit: 'now', count: 0 }],
    ['2026-12-24T11:59:10Z', { unit: 'now', count: 0 }],
    ['2026-12-24T11:58:00Z', { unit: 'minutes', count: 2 }],
    ['2026-12-24T09:00:00Z', { unit: 'hours', count: 3 }],
    // Less than 24 hours, but yesterday in Cairo.
    ['2026-12-23T20:00:00Z', { unit: 'days', count: 1 }],
    ['2026-12-18T12:00:00Z', { unit: 'days', count: 6 }],
    ['2026-12-17T12:00:00Z', null],
  ])('%s', (iso, expected) => expect(timeAgo(iso, now)).toEqual(expected))
})
