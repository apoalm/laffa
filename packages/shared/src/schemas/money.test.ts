import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import { complaintAnswerSchema, moveSchema, payoutSchema, topupSchema, topupSettingsSchema, unpaidReturnSchema } from './money'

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

describe('the answer to a complaint', () => {
  const values = { answer: ' عندك حق ', refund: '', isRepaid: false, isCharged: false }
  const ofCustomer = complaintAnswerSchema({ isByDriver: false, canRepay: false, itemsCents: 25_200, maxRefundCents: 22_700 })
  const ofDriver = (canRepay: boolean) => complaintAnswerSchema({ isByDriver: true, canRepay, itemsCents: 25_200, maxRefundCents: 0 })

  it('may give a customer back what they paid at most, and take it from the store', () => {
    expect(ofCustomer.parse(values)).toEqual({ answer: 'عندك حق', refundCents: 0, chargeStore: false })
    expect(ofCustomer.parse({ ...values, refund: '227', isCharged: true })).toEqual({ answer: 'عندك حق', refundCents: 22_700, chargeStore: true })
    expect(errors(ofCustomer, { ...values, refund: '227.01' })).toEqual({ refund: 'refund_too_big' })
    for (const refund of ['0', '-1', 'x']) expect(errors(ofCustomer, { ...values, refund })).toEqual({ refund: 'amount_invalid' })
    // Nothing was given, so there is nothing to take.
    expect(ofCustomer.parse({ ...values, isCharged: true, isRepaid: true })).toMatchObject({ refundCents: 0, chargeStore: false })
  })

  it('gives a driver the price of the items, or nothing', () => {
    expect(ofDriver(true).parse({ ...values, isRepaid: true, isCharged: true })).toEqual({ answer: 'عندك حق', refundCents: 25_200, chargeStore: true })
    expect(ofDriver(true).parse({ ...values, refund: '5', isCharged: true })).toEqual({ answer: 'عندك حق', refundCents: 0, chargeStore: false })
    // The store paid in the meantime.
    expect(ofDriver(false).parse({ ...values, isRepaid: true })).toMatchObject({ refundCents: 0 })
  })

  it('needs words', () => {
    expect(errors(ofCustomer, { ...values, answer: 'لا' })).toEqual({ answer: 'answer_invalid' })
    expect(errors(ofCustomer, { ...values, answer: 'ا'.repeat(1001) })).toEqual({ answer: 'answer_invalid' })
  })
})

it('a driver says what the store did', () => {
  expect(unpaidReturnSchema.parse({ description: ' مش راضي ' })).toEqual({ description: 'مش راضي' })
  expect(errors(unpaidReturnSchema, { description: 'لا' })).toEqual({ description: 'description_invalid' })
})
