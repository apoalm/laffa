import { type DayPeriod, isVisitOver, type ServiceStatus, type ServiceTiming } from './crafts'
import { cairoDayEnd, cairoDayOf } from './dates'
import type { OrderStatus } from './order-steps'
import type { PrescriptionStatus } from './prescription-steps'

type Waiting = {
  status: OrderStatus
  createdAt: string
  /** When drivers were offered it, which is again when an admin gives it back. Null if it is not offered. */
  offeredAt: string | null
  /** They cannot read it any more, and the customer waits for them. */
  isDriverSuspended: boolean
}

type WaitingChat = {
  status: PrescriptionStatus
  /** The oldest message without an answer. Null while it is up to the customer. */
  waitingSince: string | null
  firstReplyAt: string | null
  lastMessageAt: string
}

/** From platform_settings. */
type Limits = { merchantMinutes: number; driverMinutes: number }

export type OrderAlert = { kind: 'driverSuspended' } | { kind: 'noAnswer' | 'noDriver'; minutes: number }

/** Whether an admin has to step in: a store that does not answer, an order that no driver takes, or one whose driver was suspended. */
export function orderAlert({ status, createdAt, offeredAt, isDriverSuspended }: Waiting, limits: Limits, now: number): OrderAlert | null {
  if (status === 'driver_assigned' || status === 'picked_up') return isDriverSuspended ? { kind: 'driverSuspended' } : null
  const since = status === 'pending' ? createdAt : status === 'accepted' ? offeredAt : null
  if (!since) return null
  const [kind, limit] = status === 'pending' ? (['noAnswer', limits.merchantMinutes] as const) : (['noDriver', limits.driverMinutes] as const)
  const minutes = minutesSince(since, now)
  return minutes >= limit ? { kind, minutes } : null
}

const minutesSince = (at: string, now: number) => Math.floor((now - Date.parse(at)) / 60_000)

/** A pharmacy that answered, and then sends no quote, has forgotten it or waits for a customer who left. */
const STALLED_MINUTES = 30

export type ChatAlert = { kind: 'late' | 'stalled'; minutes: number }

/** The same for the chat of a prescription, until it is an order. */
export function chatAlert({ status, waitingSince, firstReplyAt, lastMessageAt }: WaitingChat, { merchantMinutes }: Pick<Limits, 'merchantMinutes'>, now: number): ChatAlert | null {
  if (status !== 'pending' && status !== 'quoted') return null
  if (waitingSince !== null) {
    const minutes = minutesSince(waitingSince, now)
    return minutes >= merchantMinutes ? { kind: 'late', minutes } : null
  }
  if (status !== 'pending' || firstReplyAt === null) return null
  const minutes = minutesSince(lastMessageAt, now)
  return minutes >= STALLED_MINUTES ? { kind: 'stalled', minutes } : null
}

type WaitingService = {
  status: ServiceStatus
  timing: ServiceTiming
  on: string | null
  period: DayPeriod | null
  /** When craftsmen were offered it, which is again when an admin gives it back. Null if it is not offered. */
  offeredAt: string | null
  acceptedAt: string | null
  /** They cannot read it any more, and nobody told the customer. */
  isCraftsmanSuspended: boolean
}

export type ServiceAlert = { kind: 'suspended' } | { kind: 'noCraftsman'; minutes: number } | { kind: 'timePassed' | 'stillOpen'; /** Of Cairo. */ day: string }

/** The same for a request for a craftsman: nobody took it, in time or at all, its craftsman was suspended, or its day is over and it is still open. */
export function serviceAlert(service: WaitingService, { craftsmanMinutes }: { craftsmanMinutes: number }, now: number): ServiceAlert | null {
  const { status, on, offeredAt, acceptedAt } = service
  if (status === 'pending') {
    if (on !== null && isVisitOver(service, now)) return { kind: 'timePassed', day: on }
    if (offeredAt === null) return null
    const minutes = minutesSince(offeredAt, now)
    return minutes >= craftsmanMinutes ? { kind: 'noCraftsman', minutes } : null
  }
  if (status !== 'accepted' && status !== 'quoted' && status !== 'approved') return null
  if (service.isCraftsmanSuspended) return { kind: 'suspended' }
  const day = on ?? (acceptedAt && cairoDayOf(acceptedAt))
  return day !== null && Date.parse(cairoDayEnd(day)) <= now ? { kind: 'stillOpen', day } : null
}
