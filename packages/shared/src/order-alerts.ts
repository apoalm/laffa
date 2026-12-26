import type { OrderStatus } from './order-steps'

type Waiting = {
  status: OrderStatus
  createdAt: string
  /** When drivers were offered it, which is again when an admin gives it back. Null if it is not offered. */
  offeredAt: string | null
}

/** From platform_settings. */
type Limits = { merchantMinutes: number; driverMinutes: number }

export type OrderAlert = { kind: 'noAnswer' | 'noDriver'; minutes: number }

/** Whether an admin has to step in: a store that does not answer, or an order that no driver takes. */
export function orderAlert({ status, createdAt, offeredAt }: Waiting, limits: Limits, now: number): OrderAlert | null {
  const since = status === 'pending' ? createdAt : status === 'accepted' ? offeredAt : null
  if (!since) return null
  const [kind, limit] = status === 'pending' ? (['noAnswer', limits.merchantMinutes] as const) : (['noDriver', limits.driverMinutes] as const)
  const minutes = Math.floor((now - Date.parse(since)) / 60_000)
  return minutes >= limit ? { kind, minutes } : null
}
