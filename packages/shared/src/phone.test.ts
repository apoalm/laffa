import { describe, expect, it, test } from 'vitest'

import { formatPhone, normalizeEgyptPhone, toLatinDigits } from './phone'

describe('toLatinDigits', () => {
  it('converts Arabic-Indic and Extended Arabic-Indic digits and keeps the rest', () => {
    expect(toLatinDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789')
    expect(toLatinDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789')
    expect(toLatinDigits('كود ١2-۳')).toBe('كود 12-3')
  })
})

describe('normalizeEgyptPhone', () => {
  test.each([
    '01012345678',
    '1012345678',
    '+20 10 1234 5678',
    '0020 1012345678',
    '٠١٠١٢٣٤٥٦٧٨',
    '010-1234-5678',
    '201012345678',
  ])('%s', (v) => expect(normalizeEgyptPhone(v)).toBe('+201012345678'))

  test.each(['', '010123456', '01312345678', '0212345678', '010123456789', '+966512345678', '201312345678'])(
    '%s',
    (v) => expect(normalizeEgyptPhone(v)).toBeNull(),
  )

  it('ignores the invisible direction marks that come with a pasted number', () => {
    expect(normalizeEgyptPhone('\u200F\u202A01012345678\u202C')).toBe('+201012345678')
  })
})

describe('formatPhone', () => {
  it('groups an Egyptian E.164 number', () => {
    expect(formatPhone('+201012345678')).toBe('+20 10 1234 5678')
  })

  it('returns anything else unchanged', () => {
    expect(formatPhone('+966512345678')).toBe('+966512345678')
  })
})
