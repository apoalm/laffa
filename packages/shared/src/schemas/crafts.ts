import { z } from 'zod'

import { PERIODS } from '../crafts'
import { cairoDayEnd } from '../dates'
import { MAX_COMPLAINT_PHOTOS } from './customer'
import { code, id, price, text } from './fields'

// The forms around a request for a craftsman. Texts of the fields go in, and what the database stores comes out.

export const MAX_SERVICE_PHOTOS = 3
/** As in the database: 50,000 pounds. */
const MAX_QUOTE_CENTS = 5_000_000

const photos = (max: number) =>
  z
    .array(z.string().nullable())
    .transform((paths) => paths.filter((path) => path !== null))
    .refine((paths) => paths.length <= max, code('too_many_photos'))
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

export const serviceRequestSchema = z
  .object({
    tradeId: id('choice_required'),
    description: text(3, 1000, 'description_invalid'),
    /** The paths of the photos. A place that is empty has none. */
    photos: photos(MAX_SERVICE_PHOTOS),
    addressId: z.string(code('address_not_found')),
    timing: z.enum(['now', 'scheduled'], code('choice_required')),
    day: z.string().nullable(),
    period: z.enum(PERIODS).nullable(),
  })
  .superRefine(({ timing, day, period }, ctx) => {
    if (timing === 'now') return
    if (day === null) ctx.addIssue({ code: 'custom', path: ['day'], message: 'choice_required' })
    if (period === null) ctx.addIssue({ code: 'custom', path: ['period'], message: 'choice_required' })
  })
  // Somebody may choose a day, and then that it is for now.
  .transform((request) => (request.timing === 'now' ? { ...request, day: null, period: null } : request))

export type ServiceRequestValues = z.output<typeof serviceRequestSchema>

export const serviceQuoteSchema = z.object({
  price: price(100).refine((cents) => cents <= MAX_QUOTE_CENTS, code('amount_invalid')),
  /** What the craftsman will do, and who pays for the parts. The customer agrees to both. */
  work: text(3, 500, 'work_invalid'),
})

export const replySchema = z.object({ reply: text(3, 1000, 'reply_invalid') })

export const SERVICE_COMPLAINT_KINDS = ['quality', 'delay', 'overcharged', 'other'] as const
export const CRAFT_REPORT_KINDS = ['not_paid', 'no_show', 'other'] as const
const description = text(3, 1000, 'description_invalid')

/** What a customer reports about a craftsman. */
export const serviceComplaintSchema = z.object({
  kind: z.enum(SERVICE_COMPLAINT_KINDS, code('choice_required')),
  description,
  photos: photos(MAX_COMPLAINT_PHOTOS),
})
/** What a craftsman reports about a customer. */
export const craftReportSchema = z.object({ kind: z.enum(CRAFT_REPORT_KINDS, code('choice_required')), description })
export type ServiceComplaintValues = z.output<typeof serviceComplaintSchema>
export type CraftReportValues = z.output<typeof craftReportSchema>

// What admins decide

export const craftsmanTermsSchema = z.object({
  centerId: id('center_not_available'),
  tradeIds: z.array(z.number()).min(1, code('trades_missing')),
})
export type CraftsmanTerms = z.output<typeof craftsmanTermsSchema>

export const extendSchema = z
  .object({ lastDay: z.string().refine(isDay, code('date_invalid')) })
  .transform(({ lastDay }) => ({ until: cairoDayEnd(lastDay) }))
