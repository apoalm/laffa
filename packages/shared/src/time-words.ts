import type { TFunction } from 'i18next'

import type { Locale } from './locale'
import { cairoTime, cairoWeekday, formatTime, type StoreStatus } from './store-hours'

// Hours as people say them: "5 العصر" and "بكرة 9 الصبح". A time is "HH:mm" in Cairo.

/** The hour from which each part of the day has its name. Before the first one it is still night. */
const PARTS = [
  [18, 'night'],
  [15, 'afternoon'],
  [12, 'noon'],
  [6, 'morning'],
  [3, 'dawn'],
] as const

export function spokenTime(t: TFunction, time: string, locale: Locale): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  if (locale === 'en') return hours === 0 && minutes === 0 ? t('time.midnight') : formatTime(time, locale).replace(':00', '')
  const clock = `${hours % 12 || 12}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`
  const part = PARTS.find(([from]) => hours >= from)?.[1] ?? 'night'
  return t(`time.${part}`, { time: clock })
}

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** Null if it is open, or if nobody can say when it opens. */
export function minutesUntilOpen(status: StoreStatus, now: number): number | null {
  if (status.state !== 'closed' || !status.opens) return null
  const days = (status.opens.weekday - cairoWeekday(now) + 7) % 7
  const minutes = days * 24 * 60 + minutesOf(status.opens.at) - minutesOf(cairoTime(now))
  // It opened today already, and next in a week.
  return minutes < 0 ? minutes + 7 * 24 * 60 : minutes
}

/** "5 العصر" today, "بكرة 9 الصبح", or "السبت 6 بالليل". Null if nobody can say when it opens. */
export function opensText(t: TFunction, status: StoreStatus, now: number, locale: Locale): string | null {
  const wait = minutesUntilOpen(status, now)
  if (wait === null || status.state !== 'closed' || !status.opens) return null
  const time = spokenTime(t, status.opens.at, locale)
  const days = Math.floor((minutesOf(cairoTime(now)) + wait) / (24 * 60))
  if (days === 0) return time
  return days === 1 ? t('time.tomorrow', { time }) : t('time.onDay', { day: t(`days.${status.opens.weekday}`), time })
}
