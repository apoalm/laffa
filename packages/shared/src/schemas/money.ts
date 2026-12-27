import { z } from 'zod'

import { parsePrice } from '../amounts'
import { normalizeEgyptPhone } from '../phone'
import { code, optional, text } from './fields'

// Money that moves by hand: a partner sends some, or an admin gives, takes and pays out.

export const TOPUP_METHODS = ['instapay', 'vodafone_cash'] as const
export const PAYOUT_METHODS = [...TOPUP_METHODS, 'cash'] as const

/** As in the database: from 1 to 50,000 pounds at once. */
const MIN_CENTS = 100
const MAX_CENTS = 5_000_000

const amount = (min = MIN_CENTS) =>
  z.string(code('amount_invalid')).transform((value, ctx) => {
    const cents = parsePrice(value)
    if (cents !== null && cents >= min && cents <= MAX_CENTS) return cents
    ctx.addIssue({ code: 'custom', message: 'amount_invalid' })
    return z.NEVER
  })

export const topupSchema = z
  .object({ amount: amount(), method: z.enum(TOPUP_METHODS, code('choice_required')), receiptPath: z.string(code('receipt_missing')) })
  .transform(({ amount: cents, ...rest }) => ({ cents, ...rest }))

export const moveSchema = z
  .object({ direction: z.enum(['add', 'take']), amount: amount(1), reason: text(3, 300, 'reason_invalid') })
  .transform(({ direction, amount: cents, reason }) => ({ cents: direction === 'add' ? cents : -cents, reason }))

export const payoutSchema = (balanceCents: number) =>
  z
    .object({
      amount: amount(1).refine((cents) => cents <= balanceCents, code('balance_too_low')),
      method: z.enum(PAYOUT_METHODS, code('choice_required')),
    })
    .transform(({ amount: cents, method }) => ({ cents, method }))

/** Vodafone Cash takes the number as it is dialled at home. */
const mobile = z.string().transform((value, ctx) => {
  const phone = normalizeEgyptPhone(value)
  if (phone) return phone.replace('+20', '0')
  ctx.addIssue({ code: 'custom', message: 'store_phone_invalid' })
  return z.NEVER
})

export const topupSettingsSchema = z
  .object({ instapay: optional(text(3, 80, 'text_required')), vodafone: optional(mobile) })
  .transform((card) => ({ instapay_address: card.instapay, vodafone_cash_number: card.vodafone }))

type Settled = {
  isByDriver: boolean
  /** The store has not repaid the driver yet. */
  canRepay: boolean
  itemsCents: number
  maxRefundCents: number
}

/** What an admin answers to a complaint, and what goes back. A driver gets the price of the items, or nothing. */
export const complaintAnswerSchema = ({ isByDriver, canRepay, itemsCents, maxRefundCents }: Settled) =>
  z
    .object({
      answer: text(3, 1000, 'answer_invalid'),
      refund: isByDriver ? z.string().transform(() => null) : optional(amount(1).refine((cents) => cents <= maxRefundCents, code('refund_too_big'))),
      isRepaid: z.boolean(),
      isCharged: z.boolean(),
    })
    .transform(({ answer, refund, isRepaid, isCharged }) => {
      const refundCents = isByDriver ? (canRepay && isRepaid ? itemsCents : 0) : (refund ?? 0)
      return { answer, refundCents, chargeStore: isCharged && refundCents > 0 }
    })

/** What a driver writes about a store that took the items back and did not repay them. */
export const unpaidReturnSchema = z.object({ description: text(3, 1000, 'description_invalid') })
