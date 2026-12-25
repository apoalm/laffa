import { describe, expect, it, test } from 'vitest'

import { cairoTime, cairoWeekday, formatTime, storeStatus, WEEK } from './store-hours'

/** Winter time in Cairo is two hours ahead of UTC. 24 December 2026 is a Thursday. */
const at = (day: number, time: string) => Date.parse(`2026-12-${day}T${time}:00+02:00`)
const day = (weekday: number, opensAt: string, closesAt: string) => ({ weekday, opensAt, closesAt })

describe('the clock in Cairo', () => {
  it('knows the day and the time', () => {
    expect([cairoWeekday(at(24, '23:30')), cairoTime(at(24, '23:30'))]).toEqual([4, '23:30'])
    expect([cairoWeekday(at(25, '00:05')), cairoTime(at(25, '00:05'))]).toEqual([5, '00:05'])
    expect(cairoTime(Date.parse('2027-07-01T10:00:00Z'))).toBe('13:00')
  })

  it('starts the week on Saturday', () => expect(WEEK).toEqual([6, 0, 1, 2, 3, 4, 5]))

  test.each([
    ['13:00', '1:00 م', '1:00 PM'],
    ['00:30:00', '12:30 ص', '12:30 AM'],
    ['12:00', '12:00 م', '12:00 PM'],
  ])('%s is written %s and %s', (time, ar, en) => {
    expect(formatTime(time, 'ar')).toBe(ar)
    expect(formatTime(time, 'en')).toBe(en)
  })
})

describe('storeStatus', () => {
  // Thursday until two at night, Saturday in the evening.
  const hours = [day(4, '13:00', '02:00'), day(6, '18:00', '23:00')]

  test.each([
    ['before it opens', 24, '12:59', { state: 'closed', opens: { weekday: 4, at: '13:00' } }],
    ['when it opens', 24, '13:00', { state: 'open', closesAt: '02:00' }],
    ['before midnight', 24, '23:00', { state: 'open', closesAt: '02:00' }],
    ['after midnight', 25, '01:30', { state: 'open', closesAt: '02:00' }],
    ['when it closes', 25, '02:00', { state: 'closed', opens: { weekday: 6, at: '18:00' } }],
    ['on a day off', 25, '15:00', { state: 'closed', opens: { weekday: 6, at: '18:00' } }],
    ['after the last day of the list', 26, '23:00', { state: 'closed', opens: { weekday: 4, at: '13:00' } }],
  ])('%s', (_, date, time, expected) => expect(storeStatus(hours, false, at(date, time))).toEqual(expected))

  it('opens again in a week if it opens on one day only', () => {
    const closed = { state: 'closed', opens: { weekday: 4, at: '09:00' } }
    expect(storeStatus([day(4, '09:00', '10:00')], false, at(24, '11:00'))).toEqual(closed)
  })

  it('takes equal times for a whole day', () => {
    const allWeek = WEEK.map((weekday) => day(weekday, '00:00', '00:00'))
    expect(storeStatus(allWeek, false, at(24, '00:00'))).toEqual({ state: 'open', closesAt: null })
    expect(storeStatus([day(4, '08:00', '08:00')], false, at(25, '07:59'))).toEqual({ state: 'open', closesAt: null })
    expect(storeStatus([day(4, '08:00', '08:00')], false, at(25, '08:00')).state).toBe('closed')
  })

  it('goes by the clock on the wall when summer time starts', () => {
    // On 30 April 2027, a Friday, the hour after midnight does not exist.
    const thursday = [day(4, '20:00', '02:00')]
    expect(storeStatus(thursday, false, Date.parse('2027-04-29T22:30:00Z')).state).toBe('open')
    expect(storeStatus(thursday, false, Date.parse('2027-04-29T23:00:00Z')).state).toBe('closed')
  })

  it('has no opening time without hours', () => {
    expect(storeStatus([], false, at(24, '12:00'))).toEqual({ state: 'closed', opens: null })
  })

  it('stays closed while the merchant paused it', () => {
    expect(storeStatus(hours, true, at(24, '14:00'))).toEqual({ state: 'paused' })
  })
})
