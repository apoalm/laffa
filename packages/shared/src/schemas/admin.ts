import { z } from 'zod'

import { couponCodeOf } from '../coupons'
import { cairoDayEnd, cairoDayStart } from '../dates'
import type { AppErrorCode } from '../errors'
import { ICON_NAMES } from '../icons'
import { REWARD_KINDS } from '../rewards'
import type { PartnerRole } from './application'
import { code, count, id, optional, percent, price, servicePhone, text } from './fields'

// The forms of the admin dashboard. Texts of the fields go in, and what the database stores comes out.

const name = () => text(1, 80, 'text_required')
const icon = z.enum(ICON_NAMES, code('choice_required'))

// Places

export const namesSchema = z.object({ nameAr: name(), nameEn: name() })
export const zoneSchema = namesSchema.extend({ fee: price(), minutes: optional(count()) })
export const centerLimitsSchema = z.object({ maxOrder: price(1), maxOpenOrders: count(), maxNowJobs: count() })

// Sections and trades

export const SECTION_COLORS = ['yellow', 'orange', 'purple', 'teal'] as const
export const BANNER_COLORS = [...SECTION_COLORS, 'navy'] as const

export const sectionSchema = namesSchema
  .extend({
    kind: z.enum(['products', 'service'], code('choice_required')),
    color: z.enum(SECTION_COLORS, code('choice_required')),
    icon,
    isReturnable: z.boolean(),
    allowsPrescription: z.boolean(),
    isActive: z.boolean(),
  })
  // A service has no items.
  .transform((section) => ({
    ...section,
    isReturnable: section.kind === 'service' ? null : section.isReturnable,
    allowsPrescription: section.kind === 'products' && section.allowsPrescription,
  }))

export const tradeSchema = namesSchema.extend({ icon, isActive: z.boolean() })

// Banners

const line = () => z.string().trim().max(80, code('text_required')).default('')
const day = z.string().default('')
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** For a form whose fields depend on a choice in it. It says everything that is wrong at once. */
function fieldsOf<Values extends { from: string; to: string }>(values: Values, ctx: z.RefinementCtx) {
  const refuse = (path: keyof Values & string, message: AppErrorCode) => ctx.addIssue({ code: 'custom', path: [path], message })
  /** The value, or null after saying what is wrong with it. */
  function read<T>(path: keyof Values & string, schema: z.ZodType<T>, error: AppErrorCode): T | null {
    const result = schema.safeParse(values[path])
    if (result.success) return result.data
    refuse(path, error)
    return null
  }
  /** From a day on, and until the end of another one if there is one. */
  function readDays() {
    const { from, to } = values
    if (!isDay(from)) refuse('from', 'date_invalid')
    if (to && !isDay(to)) refuse('to', 'date_invalid')
    else if (to && isDay(from) && to < from) refuse('to', 'date_order_invalid')
    else if (isDay(from)) return { starts_at: cairoDayStart(from), ends_at: to ? cairoDayEnd(to) : null }
    return null
  }
  return { refuse, read, readDays }
}

export const bannerSchema = z
  .object({
    titleAr: line(), titleEn: line(), subtitleAr: line(), subtitleEn: line(),
    badgeAr: line(), badgeEn: line(), buttonAr: line(), buttonEn: line(),
    color: z.enum(BANNER_COLORS, code('choice_required')),
    inside: z.enum(['icon', 'image']),
    icon: icon.optional(),
    imagePath: z.string().optional(),
    target: z.enum(['store', 'section', 'coupon']),
    storeId: z.string().optional(),
    sectionId: z.number().optional(),
    couponId: z.number().optional(),
    centerId: z.number().nullable(),
    from: day,
    to: day,
    isActive: z.boolean(),
  })
  // All in one place: checks between fields wait until each field is right by itself.
  .superRefine((banner, ctx) => {
    const refuse = (path: keyof typeof banner, message: AppErrorCode) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (!banner.titleAr) refuse('titleAr', 'text_required')
    if (!banner.titleEn) refuse('titleEn', 'text_required')
    for (const part of ['subtitle', 'badge', 'button'] as const) {
      if (banner[`${part}Ar`] && !banner[`${part}En`]) refuse(`${part}En`, 'both_languages')
      if (banner[`${part}En`] && !banner[`${part}Ar`]) refuse(`${part}Ar`, 'both_languages')
    }
    if (banner.inside === 'icon' && !banner.icon) refuse('icon', 'choice_required')
    if (banner.inside === 'image' && !banner.imagePath) refuse('imagePath', 'photos_missing')
    if (banner.target === 'store' && !banner.storeId) refuse('storeId', 'choice_required')
    if (banner.target === 'section' && !banner.sectionId) refuse('sectionId', 'choice_required')
    if (banner.target === 'coupon' && !banner.couponId) refuse('couponId', 'choice_required')
    if (!isDay(banner.from)) refuse('from', 'date_invalid')
    if (banner.to && !isDay(banner.to)) refuse('to', 'date_invalid')
    else if (banner.to && isDay(banner.from) && banner.to < banner.from) refuse('to', 'date_order_invalid')
  })
  .transform((banner) => ({
    title_ar: banner.titleAr,
    title_en: banner.titleEn,
    subtitle_ar: banner.subtitleAr || null,
    subtitle_en: banner.subtitleEn || null,
    badge_ar: banner.badgeAr || null,
    badge_en: banner.badgeEn || null,
    button_ar: banner.buttonAr || null,
    button_en: banner.buttonEn || null,
    color: banner.color,
    icon: banner.inside === 'icon' ? (banner.icon ?? null) : null,
    image_path: banner.inside === 'image' ? (banner.imagePath ?? null) : null,
    target: banner.target,
    store_id: banner.target === 'store' ? (banner.storeId ?? null) : null,
    section_id: banner.target === 'section' ? (banner.sectionId ?? null) : null,
    coupon_id: banner.target === 'coupon' ? (banner.couponId ?? null) : null,
    center_id: banner.centerId,
    starts_at: cairoDayStart(banner.from),
    ends_at: banner.to ? cairoDayEnd(banner.to) : null,
    is_active: banner.isActive,
  }))

// Coupons

export const couponSchema = z
  .object({
    code: z.string().default(''),
    kind: z.enum(['percent', 'amount']),
    /** A percent or an amount, as the kind says. */
    value: z.string().default(''),
    cap: z.string().default(''),
    min: z.string().default(''),
    centerId: z.number().nullable(),
    sectionId: z.number().nullable(),
    from: day,
    to: day,
    maxUses: z.string().default(''),
    perCustomer: z.string().default(''),
    isFirstOnly: z.boolean(),
    isActive: z.boolean(),
  })
  .transform((coupon, ctx) => {
    const { refuse, read, readDays } = fieldsOf(coupon, ctx)
    const isPercent = coupon.kind === 'percent'
    const couponCode = couponCodeOf(coupon.code)
    if (couponCode === null) refuse('code', 'coupon_code_invalid')
    const percentOff = isPercent ? read('value', count().pipe(z.number().max(100)), 'number_invalid') : null
    const amount = isPercent ? null : read('value', price(1), 'price_invalid')
    // An amount is its own limit.
    const cap = isPercent ? read('cap', optional(price(1)), 'price_invalid') : null
    const min = read('min', optional(price()), 'price_invalid')
    const maxUses = read('maxUses', optional(count()), 'number_invalid')
    const perCustomer = read('perCustomer', count(), 'number_invalid')
    const days = readDays()
    if (!days || ctx.issues.length > 0 || couponCode === null || perCustomer === null) return z.NEVER

    return {
      code: couponCode,
      discount_type: coupon.kind,
      percent: percentOff,
      amount_cents: amount,
      max_discount_cents: cap,
      min_order_cents: min ?? 0,
      center_id: coupon.centerId,
      section_id: coupon.sectionId,
      ...days,
      max_uses: maxUses,
      max_uses_per_customer: perCustomer,
      first_order_only: coupon.isFirstOnly,
      is_active: coupon.isActive,
    }
  })

// Rewards

export const rewardRuleSchema = z
  .object({
    kind: z.enum(REWARD_KINDS, code('choice_required')),
    count: z.string().default(''),
    reward: z.string().default(''),
    min: z.string().default(''),
    limit: z.string().default(''),
    from: day,
    to: day,
    isActive: z.boolean(),
  })
  .transform((rule, ctx) => {
    const { read, readDays } = fieldsOf(rule, ctx)
    const isReferral = rule.kind === 'referral'
    // A friend counts with their first order, and only friends have a limit.
    const orders = isReferral ? 1 : read('count', count(), 'number_invalid')
    const limit = isReferral ? read('limit', optional(count()), 'number_invalid') : null
    const reward = read('reward', price(1), 'price_invalid')
    const min = read('min', price(), 'price_invalid')
    const days = readDays()
    if (!days || orders === null || reward === null || min === null || ctx.issues.length > 0) return z.NEVER

    return {
      kind: rule.kind, orders_count: orders, reward_cents: reward, min_order_cents: min, monthly_limit: limit, ...days, is_active: rule.isActive,
    }
  })

// Settings, one schema for each card

export const generalSettingsSchema = z
  .object({ defaultLocale: z.enum(['ar', 'en']), supportPhone: optional(servicePhone) })
  .transform((card) => ({ default_locale: card.defaultLocale, support_phone: card.supportPhone }))

export const moneySettingsSchema = z
  .object({ commission: percent(), driverFee: price(), subscription: optional(price(1)), freeMonths: count(0) })
  .transform((card) => ({
    default_commission_bps: card.commission,
    driver_fee_cents: card.driverFee,
    subscription_cents: card.subscription,
    free_months: card.freeMonths,
  }))

/** From ten minutes to a day, as in the database. */
const quoteMinutes = () =>
  z.string(code('quote_minutes_invalid')).transform((value, ctx) => {
    const minutes = count(10).safeParse(value)
    if (minutes.success && minutes.data <= 1440) return minutes.data
    ctx.addIssue({ code: 'custom', message: 'quote_minutes_invalid' })
    return z.NEVER
  })

export const limitsSettingsSchema = z
  .object({ merchant: count(), driver: count(), craftsman: count(), quote: quoteMinutes() })
  .transform((card) => ({
    merchant_response_minutes: card.merchant,
    driver_accept_minutes: card.driver,
    craftsman_accept_minutes: card.craftsman,
    quote_minutes: card.quote,
  }))

export const afterSettingsSchema = z
  .object({ complaint: count(), review: count(), failed: count() })
  .transform((card) => ({ complaint_hours: card.complaint, review_days: card.review, failed_orders_alert: card.failed }))

// Partners

export const rejectionSchema = z.object({ reason: text(3, 300, 'reason_invalid') })

export type PartnerTerms = {
  centerId: number
  zoneId?: number
  /** Null is the default commission. */
  commissionBps?: number | null
  freeUntil?: string | null
}

const terms = z.object({ centerId: id('center_not_available') })

const storeTerms = terms
  .extend({ zoneId: z.number().optional(), ownCommission: z.boolean(), commission: z.string().default('') })
  .transform(({ centerId, zoneId, ownCommission, commission }, ctx): PartnerTerms => {
    if (zoneId === undefined) ctx.addIssue({ code: 'custom', path: ['zoneId'], message: 'zone_not_available' satisfies AppErrorCode })
    const own = ownCommission ? percent().safeParse(commission) : null
    if (own && !own.success) ctx.addIssue({ code: 'custom', path: ['commission'], message: 'commission_invalid' satisfies AppErrorCode })
    return { centerId, zoneId, commissionBps: own?.data ?? null }
  })

/** `needed` is for a craftsman, whose trial always has an end. */
const freeTerms = (needed: boolean) =>
  terms.extend({ freeUntil: day }).transform(({ centerId, freeUntil }, ctx): PartnerTerms => {
    if (freeUntil ? isDay(freeUntil) : !needed) return { centerId, freeUntil: freeUntil ? cairoDayEnd(freeUntil) : null }
    ctx.addIssue({ code: 'custom', path: ['freeUntil'], message: 'date_invalid' satisfies AppErrorCode })
    return z.NEVER
  })

const termsSchemas = { merchant: storeTerms, driver: freeTerms(false), craftsman: freeTerms(true) }

/** The fields of every role. The schema of a role takes what it needs. */
export type PartnerTermsValues = Partial<z.input<typeof storeTerms> & z.input<ReturnType<typeof freeTerms>>>

export const termsSchema = (role: PartnerRole): z.ZodType<PartnerTerms, PartnerTermsValues> => termsSchemas[role]
