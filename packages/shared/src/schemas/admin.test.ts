import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import {
  afterSettingsSchema, bannerSchema, centerLimitsSchema, couponSchema, generalSettingsSchema, limitsSettingsSchema,
  moneySettingsSchema, namesSchema, rejectionSchema, rewardRuleSchema, sectionSchema, termsSchema, tradeSchema, zoneSchema,
} from './admin'

function errors(schema: z.ZodType, values: object) {
  const { error } = schema.safeParse(values)
  return Object.fromEntries(error?.issues.map((issue) => [issue.path[0], issue.message]) ?? [])
}
const names = { nameAr: ' الغربية ', nameEn: ' El Gharbeya ' }

describe('places', () => {
  it('needs both names', () => {
    expect(namesSchema.parse(names)).toEqual({ nameAr: 'الغربية', nameEn: 'El Gharbeya' })
    expect(errors(namesSchema, { nameAr: ' ', nameEn: 'a'.repeat(81) })).toEqual({
      nameAr: 'text_required', nameEn: 'text_required',
    })
  })

  it('reads a zone, whose time is optional and whose fee may be zero', () => {
    expect(zoneSchema.parse({ ...names, fee: '20', minutes: '10' })).toMatchObject({ fee: 2000, minutes: 10 })
    expect(zoneSchema.parse({ ...names, fee: '٠', minutes: ' ' })).toMatchObject({ fee: 0, minutes: null })
    expect(errors(zoneSchema, { ...names, fee: '', minutes: '0' })).toEqual({ fee: 'price_invalid', minutes: 'number_invalid' })
  })

  it('reads the limits of a center', () => {
    expect(centerLimitsSchema.parse({ maxOrder: '1,000', maxOpenOrders: '2', maxNowJobs: '1' })).toEqual({
      maxOrder: 100000, maxOpenOrders: 2, maxNowJobs: 1,
    })
    expect(errors(centerLimitsSchema, { maxOrder: '0', maxOpenOrders: '0', maxNowJobs: 'x' })).toEqual({
      maxOrder: 'price_invalid', maxOpenOrders: 'number_invalid', maxNowJobs: 'number_invalid',
    })
  })
})

describe('sections and trades', () => {
  const section = { nameAr: 'كتب', nameEn: 'Books', kind: 'products', color: 'teal', icon: 'book-open', isReturnable: true, allowsPrescription: true, isActive: true }

  it('gives a service no rule about returns', () => {
    expect(sectionSchema.parse(section).isReturnable).toBe(true)
    expect(sectionSchema.parse(section).allowsPrescription).toBe(true)
    expect(sectionSchema.parse({ ...section, kind: 'service' })).toMatchObject({ isReturnable: null, allowsPrescription: false })
  })

  it('takes only the four colors and the icons of the list', () => {
    expect(errors(sectionSchema, { ...section, color: 'navy', icon: 'nothing' })).toEqual({
      color: 'choice_required', icon: 'choice_required',
    })
    expect(errors(tradeSchema, { nameAr: 'أ', nameEn: 'a', isActive: true })).toEqual({ icon: 'choice_required' })
  })
})

describe('rewardRuleSchema', () => {
  const rule = { kind: 'monthly_orders', count: '10', reward: '100', min: '120', limit: '', from: '2026-12-01', to: '', isActive: true }

  it('gives what the database stores', () => {
    expect(rewardRuleSchema.parse(rule)).toEqual({
      kind: 'monthly_orders', orders_count: 10, reward_cents: 10_000, min_order_cents: 12_000, monthly_limit: null,
      starts_at: '2026-11-30T22:00:00.000Z', ends_at: null, is_active: true,
    })
    expect(rewardRuleSchema.parse({ ...rule, min: '0', to: '2026-12-31' })).toMatchObject({ min_order_cents: 0, ends_at: '2026-12-31T22:00:00.000Z' })
  })

  it('counts the first order of a friend, up to a limit that only friends have', () => {
    const referral = { ...rule, kind: 'referral', count: 'x', limit: '10' }
    expect(rewardRuleSchema.parse(referral)).toMatchObject({ kind: 'referral', orders_count: 1, monthly_limit: 10 })
    expect(rewardRuleSchema.parse({ ...referral, limit: '' })).toMatchObject({ monthly_limit: null })
    expect(rewardRuleSchema.parse({ ...rule, limit: 'x' })).toMatchObject({ monthly_limit: null })
  })

  it('says what is wrong', () => {
    expect(errors(rewardRuleSchema, { ...rule, count: '0', reward: '0', min: '', from: '', to: 'x' })).toEqual({
      count: 'number_invalid', reward: 'price_invalid', min: 'price_invalid', from: 'date_invalid', to: 'date_invalid',
    })
    expect(errors(rewardRuleSchema, { ...rule, kind: 'referral', limit: '0' })).toEqual({ limit: 'number_invalid' })
    expect(errors(rewardRuleSchema, { ...rule, to: '2026-11-30' })).toEqual({ to: 'date_order_invalid' })
  })
})

describe('couponSchema', () => {
  const coupon = {
    code: ' laffa20 ', kind: 'percent', value: '20', cap: '40', min: '100', centerId: null, sectionId: 3, from: '2026-12-01', to: '2026-12-31',
    maxUses: '100', perCustomer: '1', isFirstOnly: false, isActive: true,
  }

  it('gives what the database stores', () => {
    expect(couponSchema.parse(coupon)).toEqual({
      code: 'LAFFA20', discount_type: 'percent', percent: 20, amount_cents: null, max_discount_cents: 4000, min_order_cents: 10_000, center_id: null,
      section_id: 3, starts_at: '2026-11-30T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', max_uses: 100, max_uses_per_customer: 1,
      first_order_only: false, is_active: true,
    })
  })

  it('has no limit on an amount, and reads empty fields as none', () => {
    expect(couponSchema.parse({ ...coupon, kind: 'amount', value: '25.5', min: '', to: '', maxUses: '' })).toMatchObject({
      discount_type: 'amount', percent: null, amount_cents: 2550, max_discount_cents: null, min_order_cents: 0, ends_at: null, max_uses: null,
    })
    expect(couponSchema.parse({ ...coupon, cap: '' })).toMatchObject({ max_discount_cents: null })
    // What was typed before the kind changed is not looked at.
    expect(errors(couponSchema, { ...coupon, kind: 'amount', cap: 'x' })).toEqual({})
  })

  it('says what is wrong', () => {
    expect(errors(couponSchema, { ...coupon, code: 'ab', value: '101', cap: '0', min: 'x', maxUses: '0', perCustomer: '' })).toEqual({
      code: 'coupon_code_invalid', value: 'number_invalid', cap: 'price_invalid', min: 'price_invalid', maxUses: 'number_invalid',
      perCustomer: 'number_invalid',
    })
    expect(errors(couponSchema, { ...coupon, value: '100' })).toEqual({})
    expect(errors(couponSchema, { ...coupon, kind: 'amount', value: '0' })).toEqual({ value: 'price_invalid' })
    expect(errors(couponSchema, { ...coupon, from: '', to: '2026-13-01' })).toEqual({ from: 'date_invalid', to: 'date_invalid' })
    expect(errors(couponSchema, { ...coupon, to: '2026-11-30' })).toEqual({ to: 'date_order_invalid' })
  })
})

describe('bannerSchema', () => {
  const banner = {
    titleAr: 'مشويات', titleEn: 'Grill', subtitleAr: '', subtitleEn: ' ', badgeAr: 'جديد', badgeEn: 'New', buttonAr: '', buttonEn: '',
    color: 'yellow', inside: 'icon', icon: 'soup', imagePath: 'banner_image/old.webp', target: 'section', storeId: 'store-1', sectionId: 3,
    centerId: null, from: '2026-12-24', to: '2026-12-31', isActive: true,
  }

  it('keeps only what belongs to the choices', () => {
    expect(bannerSchema.parse(banner)).toEqual({
      title_ar: 'مشويات', title_en: 'Grill', subtitle_ar: null, subtitle_en: null, badge_ar: 'جديد', badge_en: 'New',
      button_ar: null, button_en: null, color: 'yellow', icon: 'soup', image_path: null, target: 'section', store_id: null,
      section_id: 3, coupon_id: null, center_id: null, starts_at: '2026-12-23T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', is_active: true,
    })
    expect(bannerSchema.parse({ ...banner, inside: 'image', target: 'store', to: '' })).toMatchObject({
      icon: null, image_path: 'banner_image/old.webp', store_id: 'store-1', section_id: null, ends_at: null,
    })
  })

  it('may open a coupon', () => {
    expect(bannerSchema.parse({ ...banner, target: 'coupon', couponId: 5 })).toMatchObject({ target: 'coupon', coupon_id: 5, store_id: null, section_id: null })
    expect(errors(bannerSchema, { ...banner, target: 'coupon' })).toEqual({ couponId: 'choice_required' })
  })

  it('needs every text in both languages', () => {
    expect(errors(bannerSchema, { ...banner, titleEn: '', badgeEn: '', buttonAr: 'اطلب' })).toEqual({
      titleEn: 'text_required', badgeEn: 'both_languages', buttonEn: 'both_languages',
    })
    expect(errors(bannerSchema, { ...banner, subtitleEn: 'Hot' })).toEqual({ subtitleAr: 'both_languages' })
  })

  it('needs an icon or a photo, a place to go, and days in order', () => {
    expect(errors(bannerSchema, { ...banner, icon: undefined, sectionId: undefined })).toEqual({
      icon: 'choice_required', sectionId: 'choice_required',
    })
    expect(errors(bannerSchema, { ...banner, inside: 'image', imagePath: undefined, target: 'store', storeId: undefined })).toEqual({
      imagePath: 'photos_missing', storeId: 'choice_required',
    })
    expect(errors(bannerSchema, { ...banner, from: '' })).toEqual({ from: 'date_invalid' })
    expect(errors(bannerSchema, { ...banner, to: '2026-12-23' })).toEqual({ to: 'date_order_invalid' })
    expect(errors(bannerSchema, { ...banner, to: '2026-12-24' })).toEqual({})
  })
})

describe('settings', () => {
  it('reads each card', () => {
    expect(generalSettingsSchema.parse({ defaultLocale: 'en', supportPhone: '' })).toEqual({ default_locale: 'en', support_phone: null })
    expect(generalSettingsSchema.parse({ defaultLocale: 'ar', supportPhone: '١٩٠٠٠' }).support_phone).toBe('19000')
    expect(moneySettingsSchema.parse({ commission: '10', driverFee: '3', subscription: ' ', freeMonths: '0' })).toEqual({
      default_commission_bps: 1000, driver_fee_cents: 300, subscription_cents: null, free_months: 0,
    })
    expect(limitsSettingsSchema.parse({ merchant: '10', driver: '10', craftsman: '30', quote: '120' })).toEqual({
      merchant_response_minutes: 10, driver_accept_minutes: 10, craftsman_accept_minutes: 30, quote_minutes: 120,
    })
    expect(afterSettingsSchema.parse({ complaint: '24', review: '7', failed: '3' })).toEqual({
      complaint_hours: 24, review_days: 7, failed_orders_alert: 3,
    })
  })

  it('names what is wrong', () => {
    expect(errors(generalSettingsSchema, { defaultLocale: 'ar', supportPhone: 'call us' })).toEqual({ supportPhone: 'store_phone_invalid' })
    expect(errors(moneySettingsSchema, { commission: '101', driverFee: '', subscription: '0', freeMonths: '' })).toEqual({
      commission: 'commission_invalid', driverFee: 'price_invalid', subscription: 'price_invalid', freeMonths: 'number_invalid',
    })
    expect(errors(limitsSettingsSchema, { merchant: '0', driver: '10', craftsman: '30', quote: '120' })).toEqual({ merchant: 'number_invalid' })
    // As the database has it.
    for (const quote of ['', '9', '1441']) expect(errors(limitsSettingsSchema, { merchant: '1', driver: '1', craftsman: '1', quote })).toEqual({ quote: 'quote_minutes_invalid' })
    for (const quote of ['10', '1440']) expect(errors(limitsSettingsSchema, { merchant: '1', driver: '1', craftsman: '1', quote })).toEqual({})
  })
})

describe('partners', () => {
  it('needs a reason to reject', () => {
    expect(rejectionSchema.parse({ reason: ' الصورة مش واضحة ' })).toEqual({ reason: 'الصورة مش واضحة' })
    for (const reason of ['', ' ab ', 'a'.repeat(301)]) expect(errors(rejectionSchema, { reason })).toEqual({ reason: 'reason_invalid' })
  })

  it('reads the terms of each role', () => {
    const store = { centerId: 1, zoneId: 2, ownCommission: true, commission: '12.5' }
    expect(termsSchema('merchant').parse(store)).toEqual({ centerId: 1, zoneId: 2, commissionBps: 1250 })
    expect(termsSchema('merchant').parse({ ...store, ownCommission: false, commission: 'x' })).toEqual({ centerId: 1, zoneId: 2, commissionBps: null })
    expect(errors(termsSchema('merchant'), { ...store, zoneId: undefined, commission: '' })).toEqual({
      zoneId: 'zone_not_available', commission: 'commission_invalid',
    })
    expect(termsSchema('driver').parse({ centerId: 1, freeUntil: '2027-02-24' })).toEqual({ centerId: 1, freeUntil: '2027-02-24T22:00:00.000Z' })
    expect(termsSchema('driver').parse({ centerId: 1, freeUntil: '' })).toEqual({ centerId: 1, freeUntil: null })
    expect(errors(termsSchema('craftsman'), { centerId: 1, freeUntil: '' })).toEqual({ freeUntil: 'date_invalid' })
  })
})
