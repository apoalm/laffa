import type { Database } from './database.types'
import { cairoDayOf, cairoDaysAgo, cairoDayStart, cairoMoment, daysAfter } from './dates'
import type { StepState } from './order-steps'

type Enums = Database['public']['Enums']
export type ServiceStatus = Enums['service_status']
export type ServiceTiming = Enums['service_timing']
export type DayPeriod = Enums['day_period']

/** The parts of a day in which a craftsman comes, in hours of Cairo. private.period_start and private.period_end have the same. */
export const DAY_PERIODS = {
  morning: { from: 9, to: 12 },
  afternoon: { from: 12, to: 17 },
  evening: { from: 17, to: 22 },
} as const satisfies Record<DayPeriod, { from: number; to: number }>
export const PERIODS = Object.keys(DAY_PERIODS) as DayPeriod[]

export const periodStart = (day: string, period: DayPeriod) => cairoMoment(day, DAY_PERIODS[period].from)
export const periodEnd = (day: string, period: DayPeriod) => cairoMoment(day, DAY_PERIODS[period].to)
/** From then on no craftsman is offered a request that nobody took. One that is for now has no such end. */
export const isVisitOver = ({ on, period }: { on: string | null; period: DayPeriod | null }, now: number) =>
  on !== null && period !== null && Date.parse(periodEnd(on, period)) <= now

/** What is left of a day. Who needs somebody in a part that has begun asks for now. */
export const openPeriods = (day: string, now: number): DayPeriod[] => PERIODS.filter((period) => Date.parse(periodStart(day, period)) > now)

/** As far as the database lets a customer plan, today included. */
const DAYS = 7

/** The days that can be chosen, today first if something of it is left. */
export function bookableDays(now: number): string[] {
  const today = cairoDayOf(new Date(now).toISOString())
  return Array.from({ length: DAYS }, (_, index) => daysAfter(today, index)).filter((day) => openPeriods(day, now).length > 0)
}

const WEEKDAYS = ['days.0', 'days.1', 'days.2', 'days.3', 'days.4', 'days.5', 'days.6'] as const

/** The text with the name of a day, or null for one that is over or not in the next seven: then show the date. */
export function dayName(day: string, now: number): 'craft.day.today' | 'craft.day.tomorrow' | (typeof WEEKDAYS)[number] | null {
  const ahead = -cairoDaysAgo(cairoDayStart(day), now)
  if (ahead === 0) return 'craft.day.today'
  if (ahead === 1) return 'craft.day.tomorrow'
  return ahead > 1 && ahead < DAYS ? (WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? null) : null
}

const WAY = ['search', 'accepted', 'quote', 'work', 'done'] as const
export type ServiceStep = (typeof WAY)[number]
const PLACE: Partial<Record<ServiceStatus, number>> = { pending: 0, accepted: 1, quoted: 2, approved: 3, completed: 4 }

/** The steps as a customer sees them, none for a request that was called off. The history is the oldest first. */
export function serviceSteps(
  status: ServiceStatus,
  history: readonly { status: ServiceStatus; at: string }[],
): { step: ServiceStep; state: StepState; at: string | null }[] {
  if (status === 'cancelled') return []
  // When it came to each step that it is past or at. Nobody asks when the search began.
  let times: (string | undefined)[] = []
  for (const one of history) {
    const place = PLACE[one.status]
    if (place === undefined) continue
    // An admin took it from its craftsman, so it starts again.
    if (place < times.length) times = times.slice(0, place)
    times[place] = place === 0 ? undefined : one.at
  }
  const isDeclined = status === 'rejected_after_quote'
  const now = isDeclined ? 2 : (PLACE[status] ?? 0)
  if (isDeclined) times[now] = history.findLast((one) => one.status === status)?.at
  return WAY.map((step, index) => ({
    step,
    state: index < now || status === 'completed' ? 'done' : index > now ? 'todo' : isDeclined ? 'fail' : 'now',
    at: times[index] ?? null,
  }))
}
