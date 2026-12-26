import type { TFunction } from 'i18next'

import type { Database } from './database.types'
import type { Locale } from './locale'
import { formatPrice } from './money'

/** Why a coupon takes nothing off, as private.check_coupon says it. */
export const COUPON_PROBLEMS = ['too_many', 'not_found', 'ended', 'used_up', 'place', 'used', 'first_only', 'min'] as const
export type CouponProblem = (typeof COUPON_PROBLEMS)[number]

/** A code as coupons have it, whatever way somebody typed it. Null if it cannot be one. */
export function couponCodeOf(text: string): string | null {
  const code = text.trim().toUpperCase()
  return /^[A-Z0-9]{3,20}$/.test(code) ? code : null
}

type Coupon = Pick<Database['public']['Tables']['coupons']['Row'], 'percent' | 'amount_cents' | 'max_discount_cents'>

/** What it takes off, in a few words. */
export function couponText(t: TFunction, locale: Locale, coupon: Coupon): string {
  if (coupon.percent === null) return t('coupon.amount', { amount: formatPrice(coupon.amount_cents ?? 0, locale) })
  const percent = `${coupon.percent}%`
  if (coupon.max_discount_cents === null) return t('coupon.percent', { percent })
  return t('coupon.percentUpTo', { percent, max: formatPrice(coupon.max_discount_cents, locale) })
}
