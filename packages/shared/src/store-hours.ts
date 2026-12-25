import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { arEG, enUS } from 'date-fns/locale'

import type { Locale } from './locale'

// The hours of a store go by the clock on the wall in Cairo. A time is "HH:mm", and the database adds seconds.

const CAIRO = 'Africa/Cairo'

/** The days as people list them, by their number in the database: 0 is Sunday. */
export const WEEK = [6, 0, 1, 2, 3, 4, 5] as const
export type Weekday = (typeof WEEK)[number]

export const cairoWeekday = (now: number) => new TZDate(now, CAIRO).getDay() as Weekday
export const cairoTime = (now: number) => format(new TZDate(now, CAIRO), 'HH:mm')

export function formatTime(time: string, locale: Locale): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return format(new Date(2000, 0, 1, hours, minutes), 'h:mm a', { locale: locale === 'ar' ? arEG : enUS })
}

/** A day that is not in the list is a day off. */
export type DayHours = { weekday: number; opensAt: string; closesAt: string }

export type StoreStatus =
  | { state: 'open'; /** Null if it is open for 24 hours. */ closesAt: string | null }
  | { state: 'closed'; /** Null without any hours. */ opens: { weekday: Weekday; at: string } | null }
  | { state: 'paused' }

const short = (time: string) => time.slice(0, 5)

/** Whether customers can order now. The database decides it again for every order. */
export function storeStatus(hours: readonly DayHours[], isPaused: boolean, now: number): StoreStatus {
  if (isPaused) return { state: 'paused' }
  const today = cairoWeekday(now)
  const time = cairoTime(now)
  const of = (weekday: number) => hours.find((day) => day.weekday === weekday)
  const open = (day: DayHours): StoreStatus => {
    const [from, to] = [short(day.opensAt), short(day.closesAt)]
    return { state: 'open', closesAt: from === to ? null : to }
  }

  // Closing at or before the opening time means the next day.
  const yesterday = of((today + 6) % 7)
  if (yesterday && short(yesterday.closesAt) <= short(yesterday.opensAt) && time < short(yesterday.closesAt)) return open(yesterday)
  const current = of(today)
  if (current) {
    const [from, to] = [short(current.opensAt), short(current.closesAt)]
    if (time >= from && (to <= from || time < to)) return open(current)
  }

  for (let after = 0; after <= 7; after += 1) {
    const next = of((today + after) % 7)
    if (next && (after > 0 || time < short(next.opensAt))) {
      return { state: 'closed', opens: { weekday: next.weekday as Weekday, at: short(next.opensAt) } }
    }
  }
  return { state: 'closed', opens: null }
}
