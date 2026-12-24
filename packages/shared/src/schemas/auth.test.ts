import { describe, expect, it, test } from 'vitest'

import {
  fullNameSchema,
  inviteCodeSchema,
  otpSchema,
  passwordSchema,
  phoneSchema,
  registrationFormSchema,
  signInFormSchema,
} from './auth'

const messageOf = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message

describe('phoneSchema', () => {
  it('outputs E.164', () => {
    expect(phoneSchema.parse('٠١٠ ١٢٣٤ ٥٦٧٨')).toBe('+201012345678')
  })

  test.each(['', '0212345678', undefined])('%s is invalid_phone', (v) => {
    expect(messageOf(phoneSchema.safeParse(v))).toBe('invalid_phone')
  })
})

describe('passwordSchema', () => {
  it('needs at least 8 characters', () => {
    expect(passwordSchema.parse('a'.repeat(8))).toBe('a'.repeat(8))
    expect(messageOf(passwordSchema.safeParse('a'.repeat(7)))).toBe('weak_password')
    expect(messageOf(passwordSchema.safeParse(undefined))).toBe('weak_password')
  })
})

describe('otpSchema', () => {
  it('accepts Arabic-Indic digits and outputs Latin digits', () => {
    expect(otpSchema.parse('١٢٣٤٥٦')).toBe('123456')
    expect(otpSchema.parse('123456')).toBe('123456')
  })

  test.each(['12345', '1234567', '12a456', '', undefined])('%s is code_invalid', (v) => {
    expect(messageOf(otpSchema.safeParse(v))).toBe('code_invalid')
  })
})

describe('fullNameSchema', () => {
  it('trims and accepts 2 to 80 characters', () => {
    expect(fullNameSchema.parse('  علي  ')).toBe('علي')
    expect(fullNameSchema.parse('a'.repeat(80))).toHaveLength(80)
  })

  test.each([' a ', 'a'.repeat(81), undefined])('%s is name_invalid', (v) => {
    expect(messageOf(fullNameSchema.safeParse(v))).toBe('name_invalid')
  })
})

describe('inviteCodeSchema', () => {
  it('trims and uppercases', () => {
    expect(inviteCodeSchema.parse('  ab12cd ')).toBe('AB12CD')
  })

  it('converts Arabic-Indic digits', () => {
    expect(inviteCodeSchema.parse(' ab١٢۳ ')).toBe('AB123')
  })

  test.each([undefined, '', '   '])('%j becomes undefined', (v) => {
    expect(inviteCodeSchema.parse(v)).toBeUndefined()
  })
})

describe('signInFormSchema', () => {
  test.each(['', undefined])('%j is wrong_password, so an empty form asks nothing', (password) => {
    expect(messageOf(signInFormSchema.safeParse({ password }))).toBe('wrong_password')
  })

  it('leaves the password as it was typed', () => {
    expect(signInFormSchema.parse({ password: ' x ' })).toEqual({ password: ' x ' })
  })
})

describe('registrationFormSchema', () => {
  const form = { fullName: 'سارة', password: 'secret123' }

  test.each(['merchant', 'driver', 'craftsman'] as const)('a partner can be a %s', (role) => {
    expect(registrationFormSchema('partners').parse({ ...form, role }).role).toBe(role)
  })

  it('knows the roles of each site, and never admin', () => {
    expect(registrationFormSchema('customer').parse({ ...form, role: 'customer' }).role).toBe('customer')
    for (const role of [undefined, 'customer', 'admin']) {
      expect(messageOf(registrationFormSchema('partners').safeParse({ ...form, role }))).toBe('role_not_allowed')
    }
    expect(messageOf(registrationFormSchema('customer').safeParse({ ...form, role: 'driver' }))).toBe('role_not_allowed')
  })
})
