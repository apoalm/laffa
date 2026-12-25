import { describe, expect, it, test } from 'vitest'

import { createI18n } from './i18n/create-i18n'
import type { StoreStatus } from './store-hours'
import { minutesUntilOpen, opensText, spokenTime } from './time-words'

const { t: ar } = createI18n('ar', { ar: {}, en: {} })
const { t: en } = createI18n('en', { ar: {}, en: {} })

test.each([
  ['17:00', '5 العصر', '5 PM'],
  ['00:00', '12 بالليل', 'midnight'],
  ['05:30', '5:30 الفجر', '5:30 AM'],
  ['13:00', '1 الضهر', '1 PM'],
  ['12:00', '12 الضهر', '12 PM'],
  ['09:00', '9 الصبح', '9 AM'],
  ['18:00', '6 بالليل', '6 PM'],
  ['02:59', '2:59 بالليل', '2:59 AM'],
  ['03:00', '3 الفجر', '3 AM'],
  ['06:00', '6 الصبح', '6 AM'],
  ['14:59', '2:59 الضهر', '2:59 PM'],
  ['15:00', '3 العصر', '3 PM'],
  ['00:30', '12:30 بالليل', '12:30 AM'],
])('%s is said %s and %s', (time, arabic, english) => {
  expect(spokenTime(ar, time, 'ar')).toBe(arabic)
  expect(spokenTime(en, time, 'en')).toBe(english)
})

/** Winter time in Cairo is two hours ahead of UTC. 24 December 2026 is a Thursday. */
const now = Date.parse('2026-12-24T15:00:00+02:00')
const closed = (weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6, at: string): StoreStatus => ({ state: 'closed', opens: { weekday, at } })

describe('when a store opens', () => {
  test.each([
    ['in two hours', closed(4, '17:00'), '5 العصر', '5 PM', 120],
    ['tomorrow', closed(5, '09:00'), 'بكرة 9 الصبح', 'tomorrow at 9 AM', 18 * 60],
    ['in three days', closed(0, '18:00'), 'الحد 6 بالليل', 'Sunday at 6 PM', 75 * 60],
    ['in a week, on the same day', closed(4, '09:00'), 'الخميس 9 الصبح', 'Thursday at 9 AM', 162 * 60],
    ['without any hours', { state: 'closed', opens: null } as const, null, null, null],
    ['while it is paused', { state: 'paused' } as const, null, null, null],
    ['while it is open', { state: 'open', closesAt: null } as const, null, null, null],
  ])('%s', (_, status, arabic, english, minutes) => {
    expect(opensText(ar, status, now, 'ar')).toBe(arabic)
    expect(opensText(en, status, now, 'en')).toBe(english)
    expect(minutesUntilOpen(status, now)).toBe(minutes)
  })

  it('knows that Friday comes before Saturday, and Saturday before Sunday', () => {
    const saturday = Date.parse('2026-12-26T23:30:00+02:00')
    expect(opensText(ar, closed(0, '00:00'), saturday, 'ar')).toBe('بكرة 12 بالليل')
    expect(minutesUntilOpen(closed(0, '00:00'), saturday)).toBe(30)
  })
})
