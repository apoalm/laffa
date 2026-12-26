import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import { moveSchema, payoutSchema, topupSchema, topupSettingsSchema } from './money'

function errors(schema: z.ZodType, values: object) {
  const { error } = schema.safeParse(values)
  return Object.fromEntries(error?.issues.map((issue) => [issue.path[0], issue.message]) ?? [])
}

describe('a transfer to Laffa', () => {
  const topup = { amount: '100', method: 'instapay', receiptPath: 'topup_receipt/1.webp' }

  it('takes from 1 to 50,000 pounds', () => {
    expect(topupSchema.parse(topup)).toEqual({ cents: 10_000, method: 'instapay', receiptPath: 'topup_receipt/1.webp' })
    expect(topupSchema.parse({ ...topup, amount: '١' }).cents).toBe(100)
    expect(topupSchema.parse({ ...topup, amount: '50,000' }).cents).toBe(5_000_000)
    for (const amount of ['', '0', '0.99', '50000.5', '-5', 'مية']) {
      expect(errors(topupSchema, { ...topup, amount })).toEqual({ amount: 'amount_invalid' })
    }
  })

  it('needs a method and the photo', () => {
    expect(errors(topupSchema, { amount: '5' })).toEqual({ method: 'choice_required', receiptPath: 'receipt_missing' })
  })
})

describe('an entry by hand', () => {
  it('adds or takes', () => {
    expect(moveSchema.parse({ direction: 'add', amount: '50', reason: ' تعويض ' })).toEqual({ cents: 5000, reason: 'تعويض' })
    expect(moveSchema.parse({ direction: 'take', amount: '50.25', reason: 'غلطة' })).toEqual({ cents: -5025, reason: 'غلطة' })
  })

  it('says what is wrong', () => {
    expect(errors(moveSchema, { direction: 'add', amount: '0', reason: 'xy' })).toEqual({ amount: 'amount_invalid', reason: 'reason_invalid' })
  })
})

describe('a payout', () => {
  it('is never more than the balance', () => {
    expect(payoutSchema(31_200).parse({ amount: '312', method: 'cash' })).toEqual({ cents: 31_200, method: 'cash' })
    expect(errors(payoutSchema(31_200), { amount: '312.01', method: 'cash' })).toEqual({ amount: 'balance_too_low' })
    expect(errors(payoutSchema(31_200), { amount: '0', method: 'cash' })).toEqual({ amount: 'amount_invalid' })
  })
})

describe('the accounts for transfers', () => {
  it('are stored as people type them into their bank', () => {
    expect(topupSettingsSchema.parse({ instapay: ' laffa@instapay ', vodafone: '+20 10 0000 0009' })).toEqual({
      instapay_address: 'laffa@instapay', vodafone_cash_number: '01000000009',
    })
    expect(topupSettingsSchema.parse({ instapay: '', vodafone: ' ' })).toEqual({ instapay_address: null, vodafone_cash_number: null })
  })

  it('says what is wrong', () => {
    expect(errors(topupSettingsSchema, { instapay: 'ab', vodafone: '19000' })).toEqual({ instapay: 'text_required', vodafone: 'store_phone_invalid' })
  })
})
