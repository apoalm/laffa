import { describe, expect, it, test } from 'vitest'
import type { z } from 'zod'

import {
  accountSchema, categorySchema, offerSchema, optionGroupSchema, prepTimeSchema, prescriptionQuoteSchema, productSchema, quoteCents, quoteLineCents,
  storeDetailsSchema, storeHoursSchema,
} from './merchant'

/** The code of every field that is wrong. */
function errorsOf(schema: z.ZodType, value: unknown) {
  const result = schema.safeParse(value)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]))
}

describe('storeDetailsSchema', () => {
  const store = {
    name: ' مشويات ', nameEn: '', description: '  ', descriptionEn: '', phone: '٠١٠ ٠٠٠٠ ٠٠٠١', address: 'شارع الجيش', zoneId: 3,
    minOrder: '', logoPath: null, coverPath: 'store_cover/1.webp',
  }
  it('stores empty fields as nothing, and no minimum as zero', () => {
    expect(storeDetailsSchema.parse(store)).toEqual({
      name: 'مشويات', name_en: null, description: null, description_en: null, phone: '01000000001', address: 'شارع الجيش', zone_id: 3,
      min_order_cents: 0, logo_path: null, cover_path: 'store_cover/1.webp',
    })
    expect(storeDetailsSchema.parse({ ...store, minOrder: '٥٠' }).min_order_cents).toBe(5000)
  })
  it('names what is wrong', () => {
    expect(errorsOf(storeDetailsSchema, { ...store, name: 'م', description: 'ا'.repeat(301), minOrder: '-1' })).toEqual({
      name: 'store_name_invalid', description: 'text_too_long', minOrder: 'price_invalid',
    })
  })
})

describe('storeHoursSchema', () => {
  const day = (weekday: number, isOpen: boolean, opensAt = '13:00', closesAt = '02:00') => ({ weekday, isOpen, opensAt, closesAt })
  it('leaves out the days off, whatever is in their fields', () => {
    expect(storeHoursSchema.parse({ days: [day(6, true), day(0, false, '')] })).toEqual([{ weekday: 6, opensAt: '13:00', closesAt: '02:00' }])
  })
  it('needs both times of a day that is open', () => {
    expect(errorsOf(storeHoursSchema, { days: [day(6, true), day(0, true, '13:00', '')] })).toEqual({ 'days.1.closesAt': 'hours_invalid' })
  })
})

describe('productSchema', () => {
  const option = (name: string, price = '0') => ({ name, nameEn: '', price, isAvailable: true })
  const group = (more: object = {}) => ({ name: 'الحجم', nameEn: '', isRequired: true, max: '', options: [option('صغير'), option('كبير', '20')], ...more })
  const product = (more: object = {}) => ({
    imagePath: null, name: 'كفتة', nameEn: '', description: '', categoryId: 'c', unit: 'piece', price: '١٢٫٥', isAvailable: true,
    requiresPrescription: false, groups: [], ...more,
  })

  it('reads the price as people type it', () => expect(productSchema.parse(product()).price).toBe(1250))

  it('asks for exactly one option of a required group', () => {
    expect(productSchema.parse(product({ groups: [group({ id: 'g', max: '5' })] })).groups).toEqual([
      {
        id: 'g', name: 'الحجم', name_en: null, min_select: 1, max_select: 1,
        options: [
          { name: 'صغير', name_en: null, price_cents: 0, is_available: true },
          { name: 'كبير', name_en: null, price_cents: 2000, is_available: true },
        ],
      },
    ])
  })

  it('never allows more options than there are', () => {
    const limits = (max: string) => productSchema.parse(product({ groups: [group({ isRequired: false, max })] })).groups[0]
    expect(limits('3')).toMatchObject({ min_select: 0, max_select: 2 })
    expect(limits('1')).toMatchObject({ min_select: 0, max_select: 1 })
  })

  it('names what is wrong, down to the option', () => {
    const groups = [group({ options: [] }), group({ options: [option('أ'), option('', 'x')] })]
    expect(errorsOf(productSchema, product({ name: ' ', price: '0', categoryId: undefined, groups }))).toEqual({
      name: 'item_name_invalid', price: 'price_invalid', categoryId: 'choice_required', 'groups.0.options': 'options_missing',
      'groups.1.options.1.name': 'label_invalid', 'groups.1.options.1.price': 'price_invalid',
    })
  })
})

describe('the small forms', () => {
  test.each([
    [categorySchema, { name: '', nameEn: '' }, { name: 'label_invalid' }],
    [optionGroupSchema, { name: 'إضافات', isRequired: false, max: '0' }, { max: 'number_invalid' }],
    [optionGroupSchema, { name: 'الحجم', isRequired: true, max: '' }, {}],
    [accountSchema, { name: 'م' }, { name: 'name_invalid' }],
    [prepTimeSchema, { minutes: '4' }, { minutes: 'prep_time_invalid' }],
    [prepTimeSchema, { minutes: '200' }, { minutes: 'prep_time_invalid' }],
    [prepTimeSchema, { minutes: '' }, { minutes: 'prep_time_invalid' }],
  ])('%#', (schema, value, errors) => expect(errorsOf(schema, value)).toEqual(errors))
  it('reads the minutes', () => expect(prepTimeSchema.parse({ minutes: '٢٥' })).toEqual({ minutes: 25 }))
})

describe('offerSchema', () => {
  const schema = offerSchema((productId) => (productId === 'p' ? 10000 : undefined))
  const offer = (more: object = {}) => ({
    target: 'store', kind: 'percent', percent: '20', from: '2026-12-24', to: '2026-12-31', isSometimes: false, isActive: true, ...more,
  })

  it('counts whole days in Cairo', () => {
    expect(schema.parse(offer())).toEqual({
      target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 20, amount_cents: null, min_order_cents: null,
      starts_at: '2026-12-23T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', weekdays: null, daily_from: null, daily_to: null, is_active: true,
    })
  })

  it('keeps only what belongs to the target', () => {
    const everything = { productId: 'p', categoryId: 'c', kind: 'amount', amount: '15', minOrder: '200' }
    expect(schema.parse(offer({ ...everything, target: 'product' }))).toMatchObject({
      product_id: 'p', category_id: null, discount_type: 'amount', percent: null, amount_cents: 1500, min_order_cents: null,
    })
    expect(schema.parse(offer({ ...everything, target: 'category' }))).toMatchObject({
      product_id: null, category_id: 'c', discount_type: 'percent', percent: 20, amount_cents: null,
    })
    expect(schema.parse(offer({ ...everything, target: 'order' }))).toMatchObject({ product_id: null, amount_cents: 1500, min_order_cents: 20000 })
  })

  it('takes days and hours, and all seven days for every day', () => {
    const some = { isSometimes: true, days: [6, 0], fromTime: '15:00', toTime: '18:00' }
    expect(schema.parse(offer(some))).toMatchObject({ weekdays: [0, 6], daily_from: '15:00', daily_to: '18:00' })
    expect(schema.parse(offer({ ...some, days: [0, 1, 2, 3, 4, 5, 6] })).weekdays).toBeNull()
    expect(schema.parse(offer({ ...some, isSometimes: false }))).toMatchObject({ weekdays: null, daily_from: null })
    expect(schema.parse(offer({ isSometimes: true, days: [5] }))).toMatchObject({ weekdays: [5], daily_from: null })
  })

  test.each([
    [{ percent: '100' }, { percent: 'discount_invalid' }],
    [{ percent: '' }, { percent: 'discount_invalid' }],
    [{ target: 'product' }, { productId: 'choice_required' }],
    [{ target: 'category' }, { categoryId: 'choice_required' }],
    [{ target: 'product', productId: 'p', kind: 'amount', amount: '100' }, { amount: 'discount_too_big' }],
    [{ target: 'product', productId: 'p', kind: 'amount', amount: '' }, { amount: 'price_invalid' }],
    [{ target: 'order', kind: 'amount', amount: '200', minOrder: '200' }, { amount: 'discount_too_big' }],
    [{ target: 'order' }, { minOrder: 'price_invalid' }],
    [{ to: '2026-12-23' }, { to: 'date_order_invalid' }],
    [{ from: '', to: '' }, { from: 'date_invalid', to: 'date_invalid' }],
    [{ isSometimes: true, days: [] }, { days: 'choice_required' }],
    [{ isSometimes: true, days: [1], fromTime: '15:00' }, { toTime: 'hours_invalid' }],
    [{ isSometimes: true, days: [1], fromTime: '15:00', toTime: '15:00' }, { toTime: 'hours_invalid' }],
  ])('refuses %o', (more, errors) => expect(errorsOf(schema, offer(more))).toEqual(errors))
})

describe('the quote for a prescription', () => {
  const item = (more: object = {}) => ({ name: ' Augmentin 1g ', pieces: '1', price: '185', isAvailable: true, ...more })
  const quote = (more: object = {}) => ({ items: [item()], minutes: '20', note: '', ...more })

  it('reads what a pharmacist types', () => {
    expect(prescriptionQuoteSchema.parse(quote({ items: [item(), item({ name: 'Panadol', pieces: '٢', price: '48.50' }), item({ name: 'Brufen', pieces: '', price: 'x', isAvailable: false })], note: ' اسأل دكتورك ' }))).toEqual({
      items: [
        { name: 'Augmentin 1g', pieces: 1, price_cents: 18_500 }, { name: 'Panadol', pieces: 2, price_cents: 4850 }, { name: 'Brufen', pieces: 1, price_cents: null },
      ],
      minutes: 20, note: 'اسأل دكتورك',
    })
  })

  test.each([
    [{ items: [] }, { items: 'quote_invalid' }],
    [{ items: [item({ isAvailable: false })] }, { items: 'quote_invalid' }],
    [{ items: [item({ name: ' ' })] }, { 'items.0.name': 'item_name_invalid' }],
    [{ items: [item({ pieces: '0' })] }, { 'items.0.pieces': 'number_invalid' }],
    [{ items: [item({ pieces: '100' })] }, { 'items.0.pieces': 'number_invalid' }],
    [{ items: [item({ price: '0' })] }, { 'items.0.price': 'price_invalid' }],
    [{ minutes: '4' }, { minutes: 'prep_time_invalid' }],
    [{ note: 'a'.repeat(501) }, { note: 'text_too_long' }],
  ])('refuses %o', (more, errors) => expect(errorsOf(prescriptionQuoteSchema, quote(more))).toEqual(errors))

  it('adds up what can be read so far', () => {
    expect(quoteLineCents(item({ pieces: '2' }))).toBe(37_000)
    expect(quoteLineCents(item({ price: '' }))).toBeNull()
    expect(quoteCents([item(), item({ pieces: '2', price: '48' }), item({ isAvailable: false }), item({ price: 'x' })])).toBe(28_100)
  })
})
