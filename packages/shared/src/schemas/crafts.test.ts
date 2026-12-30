import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import { craftReportSchema, craftsmanTermsSchema, extendSchema, replySchema, serviceComplaintSchema, serviceQuoteSchema, serviceRequestSchema } from './crafts'

const errors = (schema: z.ZodType, value: unknown) =>
  Object.fromEntries((schema.safeParse(value).error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]))

describe('a request for a craftsman', () => {
  const now = { tradeId: 3, description: ' حنفية بتنقط ', photos: ['a', null, 'b'], addressId: 'x', timing: 'now', day: null, period: null }

  it('for now has no day', () => {
    expect(serviceRequestSchema.parse({ ...now, day: '2027-01-10', period: 'morning' })).toEqual({
      tradeId: 3, description: 'حنفية بتنقط', photos: ['a', 'b'], addressId: 'x', timing: 'now', day: null, period: null,
    })
  })

  it('for later has a day and a part of it', () => {
    expect(serviceRequestSchema.parse({ ...now, timing: 'scheduled', day: '2027-01-10', period: 'morning' })).toMatchObject({ timing: 'scheduled', day: '2027-01-10', period: 'morning' })
    expect(errors(serviceRequestSchema, { ...now, timing: 'scheduled' })).toEqual({ day: 'choice_required', period: 'choice_required' })
  })

  it('says what is missing', () => {
    expect(errors(serviceRequestSchema, { tradeId: null, description: 'ab', photos: [], addressId: null, timing: null, day: null, period: null })).toEqual({
      tradeId: 'choice_required', description: 'description_invalid', addressId: 'address_not_found', timing: 'choice_required',
    })
    expect(errors(serviceRequestSchema, { ...now, photos: ['a', 'b', 'c', 'd'] })).toEqual({ photos: 'too_many_photos' })
  })
})

describe('the price of a job', () => {
  it('has an amount and says what for', () => {
    expect(serviceQuoteSchema.parse({ price: '1,350', work: ' تغيير الخلاط ' })).toEqual({ price: 135000, work: 'تغيير الخلاط' })
    expect(serviceQuoteSchema.parse({ price: '50000', work: 'xxx' }).price).toBe(5_000_000)
  })

  it('refuses what the database would', () => {
    expect(errors(serviceQuoteSchema, { price: '', work: '' })).toEqual({ price: 'price_invalid', work: 'work_invalid' })
    expect(errors(serviceQuoteSchema, { price: '0.5', work: 'xxx' })).toEqual({ price: 'price_invalid' })
    expect(errors(serviceQuoteSchema, { price: '50000.01', work: 'x'.repeat(501) })).toEqual({ price: 'amount_invalid', work: 'work_invalid' })
  })
})

it('reads a reply', () => {
  expect(replySchema.parse({ reply: ' شكرًا ' })).toEqual({ reply: 'شكرًا' })
  expect(errors(replySchema, { reply: 'ab' })).toEqual({ reply: 'reply_invalid' })
})

it('knows what each side may report', () => {
  const report = { description: 'اتفقنا على 350', photos: [] }
  expect(serviceComplaintSchema.parse({ ...report, kind: 'overcharged' }).kind).toBe('overcharged')
  expect(errors(serviceComplaintSchema, { ...report, kind: 'not_paid' })).toEqual({ kind: 'choice_required' })
  expect(craftReportSchema.parse({ description: 'دفع 200 بس', kind: 'not_paid' })).toEqual({ description: 'دفع 200 بس', kind: 'not_paid' })
  expect(errors(craftReportSchema, { description: 'xx', kind: 'overcharged' })).toEqual({ kind: 'choice_required', description: 'description_invalid' })
})

it('reads what an admin decides about a craftsman', () => {
  expect(craftsmanTermsSchema.parse({ centerId: 1, tradeIds: [3, 5] })).toEqual({ centerId: 1, tradeIds: [3, 5] })
  expect(errors(craftsmanTermsSchema, { centerId: 1, tradeIds: [] })).toEqual({ tradeIds: 'trades_missing' })
  // The day is the last one, and the database wants the end of it.
  expect(extendSchema.parse({ lastDay: '2027-04-25' })).toEqual({ until: '2027-04-25T22:00:00.000Z' })
  expect(errors(extendSchema, { lastDay: '' })).toEqual({ lastDay: 'date_invalid' })
})
