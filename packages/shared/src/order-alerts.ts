import type { OrderStatus } from './order-steps'
import type { PrescriptionStatus } from './prescription-steps'

type Waiting = {
  status: OrderStatus
  createdAt: string
  /** When drivers were offered it, which is again when an admin gives it back. Null if it is not offered. */
  offeredAt: string | null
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

export type OrderAlert = { kind: 'noAnswer' | 'noDriver'; minutes: number }

/** Whether an admin has to step in: a store that does not answer, or an order that no driver takes. */
export function orderAlert({ status, createdAt, offeredAt }: Waiting, limits: Limits, now: number): OrderAlert | null {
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
