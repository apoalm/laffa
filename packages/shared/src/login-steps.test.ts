import { describe, expect, test } from 'vitest'

import type { AccountStatus, SessionProfile } from './access'
import { resolveLoginStep, type LoginStep } from './login-steps'

const profile = (status: AccountStatus): SessionProfile => ({
  id: 'user-1',
  role: 'customer',
  status,
  fullName: null,
  phone: '+201012345678',
  locale: null,
  inviteCode: 'ABC123',
})

const phone = '+201012345678'
const allSteps: LoginStep[] = [
  'welcome',
  'phone',
  'password',
  'code',
  'profile',
  'forgot',
  'new-password',
]

describe('resolveLoginStep', () => {
  test.each(allSteps)('an incomplete profile turns %s into profile', (requested) => {
    const ctx = { phone: null, profile: profile('incomplete') }
    expect(resolveLoginStep(requested, ctx)).toBe('profile')
  })

  test.each<LoginStep>(['password', 'code', 'forgot'])('%s needs a phone', (requested) => {
    expect(resolveLoginStep(requested, { phone: null, profile: null })).toBe('phone')
    expect(resolveLoginStep(requested, { phone, profile: null })).toBe(requested)
  })

  test('new-password needs a session', () => {
    expect(resolveLoginStep('new-password', { phone, profile: null })).toBe('phone')
    expect(resolveLoginStep('new-password', { phone: null, profile: profile('active') })).toBe(
      'new-password',
    )
  })

  test('profile without an incomplete profile goes back to phone', () => {
    expect(resolveLoginStep('profile', { phone, profile: null })).toBe('phone')
    expect(resolveLoginStep('profile', { phone, profile: profile('active') })).toBe('phone')
  })

  test.each<LoginStep>(['welcome', 'phone'])('%s is always allowed', (requested) => {
    expect(resolveLoginStep(requested, { phone: null, profile: null })).toBe(requested)
  })
})
