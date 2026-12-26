import { expect, it } from 'vitest'

import { couponCodeOf } from './coupons'

it.each([
  [' laffa20 ', 'LAFFA20'], ['ABC', 'ABC'], ['A'.repeat(20), 'A'.repeat(20)], ['ab', null], ['A'.repeat(21), null], ['خصم20', null], ['LAFFA 20', null],
  ['', null],
])('reads the code of %j', (text, code) => {
  expect(couponCodeOf(text)).toBe(code)
})
