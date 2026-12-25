import { z } from 'zod'

import { cairoDayEnd, cairoDayStart } from '../dates'
import type { AppErrorCode } from '../errors'
import { ICON_NAMES } from '../icons'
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

export const bannerSchema = z
  .object({
    titleAr: line(), titleEn: line(), subtitleAr: line(), subtitleEn: line(),
    badgeAr: line(), badgeEn: line(), buttonAr: line(), buttonEn: line(),
    color: z.enum(BANNER_COLORS, code('choice_required')),
    inside: z.enum(['icon', 'image']),
    icon: icon.optional(),
    imagePath: z.string().optional(),
    // A banner of a coupon comes with the coupons.
    target: z.enum(['store', 'section']),
    storeId: z.string().optional(),
    sectionId: z.number().optional(),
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
    center_id: banner.centerId,
    starts_at: cairoDayStart(banner.from),
    ends_at: banner.to ? cairoDayEnd(banner.to) : null,
    is_active: banner.isActive,
  }))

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

export const limitsSettingsSchema = z
  .object({ merchant: count(), driver: count(), craftsman: count() })
  .transform((card) => ({
    merchant_response_minutes: card.merchant,
    driver_accept_minutes: card.driver,
    craftsman_accept_minutes: card.craftsman,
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
