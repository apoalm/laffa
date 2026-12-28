import { z } from 'zod'

import { cairoDayEnd, cairoDayStart } from '../dates'
import type { AppErrorCode } from '../errors'
import type { DayHours } from '../store-hours'
import { code, count, id, optional, price, servicePhone, text } from './fields'

// The forms of the dashboard of a merchant. Texts of the fields go in, and what the database stores comes out.

const refuse = (ctx: z.RefinementCtx, path: PropertyKey[], message: AppErrorCode) => ctx.addIssue({ code: 'custom', path, message })

// The store

export const storeDetailsSchema = z
  .object({
    name: text(2, 80, 'store_name_invalid'),
    nameEn: optional(text(1, 80, 'text_required')),
    description: optional(text(1, 300, 'text_too_long')),
    descriptionEn: optional(text(1, 300, 'text_too_long')),
    phone: servicePhone,
    address: text(3, 200, 'store_address_invalid'),
    zoneId: id('zone_not_available'),
    minOrder: optional(price()),
    logoPath: z.string().nullable(),
    coverPath: z.string().nullable(),
  })
  .transform((store) => ({
    name: store.name,
    name_en: store.nameEn,
    description: store.description,
    description_en: store.descriptionEn,
    phone: store.phone,
    address: store.address,
    zone_id: store.zoneId,
    min_order_cents: store.minOrder ?? 0,
    logo_path: store.logoPath,
    cover_path: store.coverPath,
  }))

const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

/** One row for each day. A day off keeps its times in the form, for when it opens again. */
export const storeHoursSchema = z
  .object({
    days: z.array(z.object({ weekday: z.number(), isOpen: z.boolean(), opensAt: z.string(), closesAt: z.string() })),
  })
  .transform(({ days }, ctx): DayHours[] =>
    days.flatMap(({ weekday, isOpen, opensAt, closesAt }, index) => {
      if (!isOpen) return []
      if (!isTime(opensAt)) refuse(ctx, ['days', index, 'opensAt'], 'hours_invalid')
      if (!isTime(closesAt)) refuse(ctx, ['days', index, 'closesAt'], 'hours_invalid')
      return [{ weekday, opensAt, closesAt }]
    }),
  )

export const accountSchema = z.object({ name: text(2, 80, 'name_invalid') })

// The menu

const label = () => text(1, 60, 'label_invalid')

export const categorySchema = z.object({ name: label(), nameEn: optional(label()) })

/** Without the options, for the sheet that changes the group itself. */
export const optionGroupSchema = z
  .object({ name: label(), nameEn: z.string().default(''), isRequired: z.boolean(), max: z.string().default('') })
  .superRefine((group, ctx) => {
    if (group.nameEn.trim().length > 60) refuse(ctx, ['nameEn'], 'label_invalid')
    if (!group.isRequired && !count().safeParse(group.max).success) refuse(ctx, ['max'], 'number_invalid')
  })

const optionSchema = z.object({
  /** Missing until the item is saved. */
  id: z.string().optional(),
  name: label(),
  nameEn: optional(label()),
  price: price(),
  isAvailable: z.boolean(),
})

const groupSchema = z
  .object({
    id: z.string().optional(),
    name: label(),
    nameEn: optional(label()),
    /** Exactly one has to be chosen. */
    isRequired: z.boolean(),
    max: z.string(),
    options: z.array(optionSchema).min(1, code('options_missing')).max(30, code('too_many_options')),
  })
  .transform(({ isRequired, max, options, nameEn, ...group }) => ({
    ...group,
    name_en: nameEn,
    min_select: isRequired ? 1 : 0,
    // "Up to 3" of two options is up to two.
    max_select: isRequired ? 1 : Math.max(1, Math.min(count().safeParse(max).data ?? 1, options.length)),
    options: options.map(({ nameEn: optionNameEn, price: price_cents, isAvailable, ...option }) => ({
      ...option,
      name_en: optionNameEn,
      price_cents,
      is_available: isAvailable,
    })),
  }))

export const productSchema = z.object({
  imagePath: z.string().nullable(),
  name: text(1, 100, 'item_name_invalid'),
  nameEn: optional(text(1, 100, 'item_name_invalid')),
  description: optional(text(1, 500, 'text_too_long')),
  categoryId: z.string(code('choice_required')).min(1, code('choice_required')),
  unit: z.enum(['piece', 'kg']),
  price: price(1),
  isAvailable: z.boolean(),
  requiresPrescription: z.boolean(),
  groups: z.array(groupSchema).max(10, code('too_many_options')),
})
export type ProductValues = z.output<typeof productSchema>

// Offers

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

type StoredDiscount = { target: string; product_id: string | null; amount_cents: number | null; min_order_cents: number | null }

/**
 * `priceOf` finds the price of an item of the store, which an amount has to stay below. The discount that is stored
 * already may be above it, if the price fell since: that must not keep the merchant from ending the offer.
 */
export const offerSchema = (priceOf: (productId: string) => number | undefined, stored?: StoredDiscount) =>
  z
    .object({
      target: z.enum(['product', 'category', 'store', 'order']),
      productId: z.string().optional(),
      categoryId: z.string().optional(),
      kind: z.enum(['percent', 'amount']),
      percent: z.string().default(''),
      amount: z.string().default(''),
      minOrder: z.string().default(''),
      from: z.string().default(''),
      to: z.string().default(''),
      /** Only on the days and hours below. */
      isSometimes: z.boolean(),
      days: z.array(z.number()).default([]),
      fromTime: z.string().default(''),
      toTime: z.string().default(''),
      isActive: z.boolean(),
    })
    .transform((offer, ctx) => {
      const { target } = offer
      // A category or a store has many prices, so an amount off makes no sense there.
      const isPercent = target === 'category' || target === 'store' || offer.kind === 'percent'
      const percent = isPercent ? (count().safeParse(offer.percent).data ?? 0) : null
      const amount = isPercent ? null : (price(1).safeParse(offer.amount).data ?? null)
      const minimum = target === 'order' ? (price(1).safeParse(offer.minOrder).data ?? null) : null

      if (target === 'product' && !offer.productId) refuse(ctx, ['productId'], 'choice_required')
      if (target === 'category' && !offer.categoryId) refuse(ctx, ['categoryId'], 'choice_required')
      if (percent !== null && (percent < 1 || percent > 99)) refuse(ctx, ['percent'], 'discount_invalid')
      if (!isPercent && amount === null) refuse(ctx, ['amount'], 'price_invalid')
      if (target === 'order' && minimum === null) refuse(ctx, ['minOrder'], 'price_invalid')
      const most = target === 'order' ? minimum : target === 'product' ? priceOf(offer.productId ?? '') : null
      const isStored =
        stored?.target === target &&
        stored.amount_cents === amount &&
        stored.min_order_cents === minimum &&
        (target !== 'product' || stored.product_id === offer.productId)
      if (amount !== null && most && amount >= most && !isStored) refuse(ctx, ['amount'], 'discount_too_big')

      if (!isDay(offer.from)) refuse(ctx, ['from'], 'date_invalid')
      if (!isDay(offer.to)) refuse(ctx, ['to'], 'date_invalid')
      else if (isDay(offer.from) && offer.to < offer.from) refuse(ctx, ['to'], 'date_order_invalid')

      const hasHours = offer.isSometimes && Boolean(offer.fromTime || offer.toTime)
      if (offer.isSometimes && offer.days.length === 0) refuse(ctx, ['days'], 'choice_required')
      if (hasHours && !isTime(offer.fromTime)) refuse(ctx, ['fromTime'], 'hours_invalid')
      if (hasHours && (!isTime(offer.toTime) || offer.toTime === offer.fromTime)) refuse(ctx, ['toTime'], 'hours_invalid')
      if (ctx.issues.length > 0) return z.NEVER

      return {
        target,
        product_id: target === 'product' ? (offer.productId ?? null) : null,
        category_id: target === 'category' ? (offer.categoryId ?? null) : null,
        discount_type: isPercent ? ('percent' as const) : ('amount' as const),
        percent,
        amount_cents: amount,
        min_order_cents: minimum,
        starts_at: cairoDayStart(offer.from),
        ends_at: cairoDayEnd(offer.to),
        weekdays: offer.isSometimes && offer.days.length < 7 ? offer.days.toSorted((a, b) => a - b) : null,
        daily_from: hasHours ? offer.fromTime : null,
        daily_to: hasHours ? offer.toTime : null,
        is_active: offer.isActive,
      }
    })
export type OfferValues = z.output<ReturnType<typeof offerSchema>>

// Orders

export const prepTimeSchema = z.object({
  minutes: z.string().transform((value, ctx) => {
    const minutes = count().safeParse(value).data
    if (minutes !== undefined && minutes >= 5 && minutes <= 180) return minutes
    refuse(ctx, [], 'prep_time_invalid')
    return z.NEVER
  }),
})

// The quote for a prescription

const MAX_PIECES = 99
const piecesOf = (value: string) => {
  const pieces = count().safeParse(value).data
  return pieces !== undefined && pieces <= MAX_PIECES ? pieces : null
}

const quoteItemSchema = z
  .object({ name: text(1, 100, 'item_name_invalid'), pieces: z.string(), price: z.string(), isAvailable: z.boolean() })
  .transform(({ name, pieces, price: priceText, isAvailable }, ctx) => {
    // Nobody has to say how much something costs that is not there.
    if (!isAvailable) return { name, pieces: 1, price_cents: null }
    const amount = piecesOf(pieces)
    const cents = price(1).safeParse(priceText).data
    if (amount === null) refuse(ctx, ['pieces'], 'number_invalid')
    if (cents === undefined) refuse(ctx, ['price'], 'price_invalid')
    return { name, pieces: amount ?? 1, price_cents: cents ?? null }
  })

/** What a pharmacist writes for a prescription. The price is what the customer pays: offers of the store do not count. */
export const prescriptionQuoteSchema = z.object({
  items: z
    .array(quoteItemSchema)
    .min(1, code('quote_invalid'))
    .max(50, code('quote_invalid'))
    .refine((items) => items.some(({ price_cents }) => price_cents !== null), code('quote_invalid')),
  minutes: prepTimeSchema.shape.minutes,
  note: optional(text(1, 500, 'text_too_long')),
})
export type PrescriptionQuote = z.output<typeof prescriptionQuoteSchema>

type TypedItem = { pieces: string; price: string; isAvailable: boolean }

/** What a line comes to while it is being written, or null as long as nobody can say. */
export function quoteLineCents({ pieces, price: priceText, isAvailable }: TypedItem): number | null {
  const amount = piecesOf(pieces)
  const cents = price(1).safeParse(priceText).data
  return isAvailable && amount !== null && cents !== undefined ? amount * cents : null
}

export const quoteCents = (items: readonly TypedItem[]) => items.reduce((sum, item) => sum + (quoteLineCents(item) ?? 0), 0)
