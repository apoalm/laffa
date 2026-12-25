import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import {
  afterSettingsSchema, bannerSchema, centerLimitsSchema, generalSettingsSchema, limitsSettingsSchema,
  moneySettingsSchema, namesSchema, rejectionSchema, sectionSchema, termsSchema, tradeSchema, zoneSchema,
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
      section_id: 3, center_id: null, starts_at: '2026-12-23T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', is_active: true,
    })
    expect(bannerSchema.parse({ ...banner, inside: 'image', target: 'store', to: '' })).toMatchObject({
      icon: null, image_path: 'banner_image/old.webp', store_id: 'store-1', section_id: null, ends_at: null,
    })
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
    expect(limitsSettingsSchema.parse({ merchant: '10', driver: '10', craftsman: '30' })).toEqual({
      merchant_response_minutes: 10, driver_accept_minutes: 10, craftsman_accept_minutes: 30,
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
    expect(errors(limitsSettingsSchema, { merchant: '0', driver: '10', craftsman: '30' })).toEqual({ merchant: 'number_invalid' })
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
