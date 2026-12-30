import { describe, expect, it, test } from 'vitest'

import {
  cairoDayEnd, cairoDayOf, cairoDaysAgo, cairoDayStart, cairoLastDayOf, formatClock, formatDate, formatDateTime, formatDay, formatMonth, formatShortDay, isMonth, lastDayOfMonthFrom, lastMonths, monthOf, monthRange, monthsAfter, timeAgo,
} from './dates'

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

test.each([
  ['2027-02-26', '2027-03-25'],
  ['2027-01-31', '2027-02-27'],
  // The clocks change at midnight, so these days begin at one.
  ['2027-04-30', '2027-05-29'],
  ['2028-04-28', '2028-05-27'],
])('a month from %s ends on %s', (from, to) => expect(lastDayOfMonthFrom(from)).toBe(to))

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

test.each([
  ['2026-12-24T12:10:00Z', '24 Dec', '24 ديسمبر'],
  // It is the next day in Cairo by then, and in another year.
  ['2026-12-31T22:30:00Z', '1 Jan 2027', '1 يناير 2027'],
])('a short day: %s', (iso, english, arabic) => {
  const now = Date.parse('2026-12-30T10:00:00Z')
  expect(formatShortDay(iso, now, 'en')).toBe(english)
  expect(formatShortDay(iso, now, 'ar')).toBe(arabic)
})

describe('months in Cairo', () => {
  it('knows the month of a moment', () => {
    expect(monthOf('2027-01-31T21:59:59Z')).toBe('2027-01')
    expect(monthOf('2027-01-31T22:00:00Z')).toBe('2027-02')
    // Summer time.
    expect(monthOf('2027-06-30T21:00:00Z')).toBe('2027-07')
  })

  it('knows its first moment, and the one after its last', () => {
    expect(monthRange('2026-11')).toEqual({ from: '2026-10-31T22:00:00.000Z', to: '2026-11-30T22:00:00.000Z' })
    expect(monthRange('2027-06')).toEqual({ from: '2027-05-31T21:00:00.000Z', to: '2027-06-30T21:00:00.000Z' })
    expect(monthRange('2026-12').to).toBe('2026-12-31T22:00:00.000Z')
  })

  it('counts back from the last one that is over', () => {
    expect(lastMonths(Date.parse('2027-01-31T21:59:59Z'), 3)).toEqual(['2026-12', '2026-11', '2026-10'])
    expect(lastMonths(Date.parse('2027-01-31T22:00:00Z'), 1)).toEqual(['2027-01'])
  })

  it('reads one from an address', () => {
    for (const month of ['2026-01', '2026-12']) expect(isMonth(month)).toBe(true)
    for (const text of ['2026-13', '2026-00', '2026-1', '2026-11-01', 'last', '']) expect(isMonth(text)).toBe(false)
  })
})

describe('when an order was', () => {
  it('writes the hour in Cairo', () => {
    expect(formatClock('2026-12-24T12:14:00Z', 'ar')).toBe('2:14 م')
    expect(formatClock('2026-12-24T12:14:00Z', 'en')).toBe('2:14 PM')
  })

  it('counts days by the calendar of Cairo', () => {
    const now = Date.parse('2026-12-24T22:30:00Z')
    // Half past midnight on the 25th, so the evening of the 24th was yesterday.
    expect(['2026-12-24T22:10:00Z', '2026-12-24T19:00:00Z', '2026-12-23T19:00:00Z'].map((iso) => cairoDaysAgo(iso, now))).toEqual([0, 1, 2])
  })

  it('names the day, and the year of an older one', () => {
    const now = Date.parse('2026-12-24T12:00:00Z')
    expect(formatDay('2026-12-19T12:00:00Z', now, 'ar')).toBe('السبت 19 ديسمبر')
    expect(formatDay('2026-12-19T12:00:00Z', now, 'en')).toBe('Sat 19 Dec')
    expect(formatDay('2025-12-19T12:00:00Z', now, 'en')).toBe('19 Dec 2025')
  })

  it('names a month, and the year of an older one', () => {
    const now = Date.parse('2026-12-31T21:59:00Z')
    expect(formatMonth('2026-11-01', now, 'ar')).toBe('نوفمبر')
    expect(formatMonth('2026-11-01', now, 'en')).toBe('November')
    expect(formatMonth('2025-11-01', now, 'en')).toBe('November 2025')
    // Two hours later it is January in Cairo.
    expect(formatMonth('2026-11-01', now + 60_000, 'ar')).toBe('نوفمبر 2026')
  })
})
