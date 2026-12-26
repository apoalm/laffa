import { expect, it } from 'vitest'

import { couponCodeOf, couponText } from './coupons'
import { createI18n } from './i18n/create-i18n'

it.each([
  [' laffa20 ', 'LAFFA20'], ['ABC', 'ABC'], ['A'.repeat(20), 'A'.repeat(20)], ['ab', null], ['A'.repeat(21), null], ['خصم20', null], ['LAFFA 20', null],
  ['', null],
])('reads the code of %j', (text, code) => {
  expect(couponCodeOf(text)).toBe(code)
})

it('says what a coupon gives', () => {
  const words = (locale: 'ar' | 'en') => {
    const { t } = createI18n(locale, { ar: {}, en: {} })
    return [
      { percent: 20, amount_cents: null, max_discount_cents: 4000 }, { percent: 10, amount_cents: null, max_discount_cents: null },
      { percent: null, amount_cents: 2500, max_discount_cents: null },
    ].map((coupon) => couponText(t, locale, coupon).replaceAll('\u00a0', ' '))
  }
  expect(words('en')).toEqual(['20% off, up to EGP 40', '10% off', 'EGP 25 off'])
  expect(words('ar')).toEqual(['خصم 20%، لحد 40 ج.م', 'خصم 10%', 'خصم 25 ج.م'])
})
