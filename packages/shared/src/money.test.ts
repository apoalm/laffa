import { describe, expect, it } from 'vitest'

import { formatNumber, formatPrice } from './money'

const NB = '\u00A0'

describe('formatPrice', () => {
  it('puts the currency after the number in Arabic and before it in English', () => {
    expect(formatPrice(15000, 'ar')).toBe(`150${NB}ج.م`)
    expect(formatPrice(15000, 'en')).toBe(`EGP${NB}150`)
  })

  it('shows two decimals only when there are piasters', () => {
    expect(formatPrice(3375, 'ar')).toBe(`33.75${NB}ج.م`)
    expect(formatPrice(3350, 'en')).toBe(`EGP${NB}33.50`)
  })

  it('groups thousands', () => {
    expect(formatPrice(117000, 'ar')).toBe(`1,170${NB}ج.م`)
  })

  it('rejects a value that is not whole piasters', () => {
    expect(() => formatPrice(10.5, 'ar')).toThrow(RangeError)
    expect(() => formatPrice(Number.NaN, 'en')).toThrow(RangeError)
  })
})

describe('formatNumber', () => {
  it('uses Latin digits in both languages', () => {
    expect(formatNumber(1234, 'ar')).toBe('1,234')
    expect(formatNumber(1234, 'en')).toBe('1,234')
  })
})
