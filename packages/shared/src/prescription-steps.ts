import type { Database } from './database.types'
import type { OrderStep, orderSteps, StepState } from './order-steps'

export type PrescriptionStatus = Database['public']['Enums']['prescription_status']

/** Abandoned: nobody went on with the chat, and there was no quote. */
type Ending = 'rejected' | 'cancelled' | 'declined' | 'expired' | 'abandoned'
export type PrescriptionStep = 'sent' | 'reviewing' | 'reviewed' | 'quote' | 'accepted' | 'preparing' | 'courier' | 'delivered' | 'failed' | Ending
type Step = { step: PrescriptionStep; /** Over: it ended, and nothing went wrong. */ state: StepState | 'over'; at: string | null }

export type PrescriptionTimes = { createdAt: string; quotedAt: string | null; closedAt: string | null }

const done = (step: PrescriptionStep, at: string | null): Step => ({ step, state: 'done', at })
const todo = (step: PrescriptionStep): Step => ({ step, state: 'todo', at: null })
const AFTER = (['preparing', 'courier', 'delivered'] as const).map(todo)

/** The steps of a prescription as its customer sees them, until there is an order. */
export function prescriptionSteps(status: PrescriptionStatus, { createdAt, quotedAt, closedAt }: PrescriptionTimes): Step[] {
  const sent = done('sent', createdAt)
  if (status === 'pending') return [sent, { step: 'reviewing', state: 'now', at: null }, todo('quote'), ...AFTER]
  const reviewed = quotedAt === null ? [] : [done('reviewed', quotedAt)]
  if (status === 'quoted') return [sent, ...reviewed, { step: 'quote', state: 'now', at: null }, ...AFTER]
  if (status === 'accepted') return [sent, ...reviewed, done('accepted', closedAt), ...AFTER]
  return [sent, ...reviewed, { step: status === 'expired' && quotedAt === null ? 'abandoned' : status, state: status === 'rejected' ? 'fail' : 'over', at: closedAt }]
}

const NAMES: Partial<Record<OrderStep, PrescriptionStep>> = { driver: 'courier' }

/** The same once it is an order: what happened before, and then the steps of the order. */
export function quotedOrderSteps(order: ReturnType<typeof orderSteps>, { createdAt, quotedAt, closedAt }: PrescriptionTimes): Step[] {
  const pickedUp = order.find(({ step }) => step === 'pickedUp')
  const rest = order
    .filter(({ step }) => step !== 'sent' && step !== 'pickedUp')
    .map(({ step, state, at }): Step => ({
      step: NAMES[step] ?? (step as PrescriptionStep),
      // The courier is on the way until the door, with the bag or without it.
      state: step === 'driver' && pickedUp?.state === 'now' ? 'now' : state,
      at,
    }))
  return [done('sent', createdAt), done('reviewed', quotedAt), done('accepted', closedAt), ...rest]
}
