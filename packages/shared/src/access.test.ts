import { describe, expect, it, test } from 'vitest'

import {
  getAccessDecision,
  roleHome,
  type AccessDecision,
  type AccountStatus,
  type AppRole,
  type SessionProfile,
  type Surface,
} from './access'

const profile = (role: AppRole, status: AccountStatus): SessionProfile => ({
  id: 'user-1',
  role,
  status,
  fullName: null,
  phone: '+201012345678',
  locale: null,
  inviteCode: 'ABC123',
})

describe('getAccessDecision', () => {
  test.each<Surface>(['customer', 'partners'])('%s: no profile is a guest', (surface) => {
    expect(getAccessDecision(surface, null)).toBe('guest')
  })

  test.each<[Surface, AppRole, AccountStatus, AccessDecision]>([
    ['customer', 'customer', 'incomplete', 'incomplete'],
    ['partners', 'merchant', 'incomplete', 'incomplete'],
    ['customer', 'merchant', 'incomplete', 'incomplete'],
    ['partners', 'customer', 'incomplete', 'incomplete'],
    ['customer', 'customer', 'active', 'ok'],
    ['customer', 'merchant', 'active', 'wrong_app'],
    ['customer', 'admin', 'active', 'wrong_app'],
    ['customer', 'driver', 'pending', 'wrong_app'],
    ['partners', 'customer', 'active', 'wrong_app'],
    ['partners', 'driver', 'pending', 'pending'],
    ['partners', 'driver', 'rejected', 'rejected'],
    ['partners', 'admin', 'active', 'ok'],
    ['customer', 'customer', 'suspended', 'suspended'],
    ['customer', 'merchant', 'suspended', 'suspended'],
    ['partners', 'customer', 'suspended', 'suspended'],
    ['partners', 'driver', 'suspended', 'suspended'],
  ])('%s: %s %s -> %s', (surface, role, status, expected) => {
    expect(getAccessDecision(surface, profile(role, status))).toBe(expected)
  })
})

describe('roleHome', () => {
  it('gives each role its home path', () => {
    expect(roleHome('customer')).toBe('/')
    expect(roleHome('merchant')).toBe('/merchant')
    expect(roleHome('driver')).toBe('/driver')
    expect(roleHome('craftsman')).toBe('/craftsman')
    expect(roleHome('admin')).toBe('/admin')
  })
})
