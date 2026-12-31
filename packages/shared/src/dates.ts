import { tz, TZDate } from '@date-fns/tz'
import { addDays, addMonths, differenceInCalendarDays, format, startOfDay } from 'date-fns'
import { arEG, enUS } from 'date-fns/locale'

import type { Locale } from './locale'
import { cairoTime, formatTime } from './store-hours'

// The database keeps moments in UTC, and people think in days of Cairo. A day is "YYYY-MM-DD", as a date
// field gives it. An end is the first moment after the last day.

const CAIRO = 'Africa/Cairo'
const inCairo = tz(CAIRO)

const toIso = (date: Date) => new Date(date.getTime()).toISOString()

function startOf(day: string) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return new TZDate(year, month - 1, date, CAIRO)
}

export const cairoDayStart = (day: string) => toIso(startOf(day))
/** An hour of a day in Cairo. */
export function cairoMoment(day: string, hour: number) {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number)
  return toIso(new TZDate(year, month - 1, date, hour, CAIRO))
}
export const daysAfter = (day: string, days: number) => format(addDays(startOf(day), days, { in: inCairo }), 'yyyy-MM-dd')
/** The last day of a month that begins with this day. It counts days, as the database does: a day may begin at one, when the clocks change. */
export const lastDayOfMonthFrom = (day: string) => daysAfter(format(addMonths(startOf(day), 1, { in: inCairo }), 'yyyy-MM-dd'), -1)
export const cairoDayEnd = (day: string) => toIso(startOfDay(addDays(startOf(day), 1, { in: inCairo }), { in: inCairo }))

export const cairoDayOf = (iso: string) => format(new TZDate(iso, CAIRO), 'yyyy-MM-dd')
/** The last day of a period that ends at this moment. */
export const cairoLastDayOf = (endIso: string) => format(new TZDate(Date.parse(endIso) - 1, CAIRO), 'yyyy-MM-dd')

/** The same day of a later month in Cairo, or the last day of that month if it is shorter. */
export const monthsAfter = (iso: string, months: number) => toIso(addMonths(new TZDate(iso, CAIRO), months))

const LOCALES = { ar: arEG, en: enUS }

export const formatDate = (iso: string, locale: Locale) =>
  format(new TZDate(iso, CAIRO), locale === 'ar' ? 'd MMMM yyyy' : 'd MMM yyyy', { locale: LOCALES[locale] })

export const formatDateTime = (iso: string, locale: Locale) =>
  formatDate(iso, locale) + format(new TZDate(iso, CAIRO), locale === 'ar' ? '، h:mm a' : ', h:mm a', { locale: LOCALES[locale] })

/** The hour of a moment, such as "2:14 م". */
export const formatClock = (iso: string, locale: Locale) => formatTime(cairoTime(Date.parse(iso)), locale)

/** 0 is today and 1 is yesterday. */
export const cairoDaysAgo = (iso: string, now: number) => differenceInCalendarDays(now, Date.parse(iso), { in: inCairo })

/** A day with its name, such as "السبت 19 ديسمبر", or with its year if that is another one. */
export function formatDay(iso: string, now: number, locale: Locale): string {
  const day = new TZDate(iso, CAIRO)
  if (day.getFullYear() !== new TZDate(now, CAIRO).getFullYear()) return formatDate(iso, locale)
  return format(day, locale === 'ar' ? 'EEEE d MMMM' : 'EEE d MMM', { locale: LOCALES[locale] })
}

/** A day without its name, such as "19 ديسمبر", or with its year if that is another one. */
export function formatShortDay(iso: string, now: number, locale: Locale): string {
  const day = new TZDate(iso, CAIRO)
  if (day.getFullYear() !== new TZDate(now, CAIRO).getFullYear()) return formatDate(iso, locale)
  return format(day, locale === 'ar' ? 'd MMMM' : 'd MMM', { locale: LOCALES[locale] })
}

/** A month by any of its days, such as "2026-11-01", with its year if that is another one. */
export function formatMonth(day: string, now: number, locale: Locale): string {
  const month = startOf(day)
  const isThisYear = month.getFullYear() === new TZDate(now, CAIRO).getFullYear()
  return format(month, isThisYear ? 'LLLL' : 'LLLL yyyy', { locale: LOCALES[locale] })
}

/** The month of a moment in Cairo, such as "2026-11". */
export const monthOf = (iso: string) => format(new TZDate(iso, CAIRO), 'yyyy-MM')
export const isMonth = (text: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(text)

/** The first moment of a month, and the first one after it. */
export function monthRange(month: string): { from: string; to: string } {
  const first = startOf(`${month}-01`)
  return { from: toIso(first), to: toIso(addMonths(first, 1)) }
}

/** The months that are over, the last one first. */
export function lastMonths(now: number, count: number): string[] {
  const first = startOf(`${monthOf(new Date(now).toISOString())}-01`)
  return Array.from({ length: count }, (_, index) => format(addMonths(first, -1 - index), 'yyyy-MM'))
}

export type Ago = { unit: 'now' | 'minutes' | 'hours' | 'days'; count: number }

/** How long ago something was, for the texts under "ago", or null after 6 days: then show the date. */
export function timeAgo(iso: string, now: number): Ago | null {
  const then = Date.parse(iso)
  const minutes = Math.floor((now - then) / 60_000)
  // The clock of a phone may be a little behind the server.
  if (minutes < 1) return { unit: 'now', count: 0 }
  if (minutes < 60) return { unit: 'minutes', count: minutes }
  const days = cairoDaysAgo(iso, now)
  if (days === 0) return { unit: 'hours', count: Math.floor(minutes / 60) }
  return days <= 6 ? { unit: 'days', count: days } : null
}
