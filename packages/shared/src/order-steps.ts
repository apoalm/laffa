import type { Database } from './database.types'

export type OrderStatus = Database['public']['Enums']['order_status']

/** The way of an order, and then how it may end before its last step. */
const WAY = ['sent', 'preparing', 'driver', 'pickedUp', 'delivered'] as const
export type OrderStep = (typeof WAY)[number] | 'rejected' | 'cancelled' | 'failed'
export type StepState = 'done' | 'now' | 'todo' | 'fail'

const PLACE: Partial<Record<OrderStatus, number>> = { pending: 0, accepted: 1, driver_assigned: 2, picked_up: 3, delivered: 4 }

/** The steps as a customer sees them. The history is in its own order, the oldest first. */
export function orderSteps(
  status: OrderStatus,
  history: readonly { status: OrderStatus; at: string }[],
): { step: OrderStep; state: StepState; at: string | null }[] {
  // When it came to each step that it is past or at.
  let times: (string | null)[] = []
  for (const one of history) {
    const place = PLACE[one.status]
    if (place === undefined) continue
    // An admin took it from its driver: the store has been preparing it all along.
    if (place < times.length) times = times.slice(0, place + 1)
    else times[place] = one.at
  }
  const step = (index: number, state: StepState) => ({ step: WAY[index] ?? 'sent', state, at: times[index] ?? null })

  const now = PLACE[status]
  if (now !== undefined) {
    const isOver = status === 'delivered'
    return WAY.map((_, index) => step(index, index < now || isOver ? 'done' : index === now ? 'now' : 'todo'))
  }
  const end = { step: status as 'rejected' | 'cancelled' | 'failed', state: 'fail' as const }
  return [...times.map((_, index) => step(index, 'done')), { ...end, at: history.findLast((one) => one.status === status)?.at ?? null }]
}
