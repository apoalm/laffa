/** Why a coupon takes nothing off, as private.check_coupon says it. */
export const COUPON_PROBLEMS = ['too_many', 'not_found', 'ended', 'used_up', 'place', 'used', 'first_only', 'min'] as const
export type CouponProblem = (typeof COUPON_PROBLEMS)[number]

/** A code as coupons have it, whatever way somebody typed it. Null if it cannot be one. */
export function couponCodeOf(text: string): string | null {
  const code = text.trim().toUpperCase()
  return /^[A-Z0-9]{3,20}$/.test(code) ? code : null
}
