import type { SessionProfile } from '@laffa/shared'
import { describe, expect, it } from 'vitest'

import { accountRedirect, suspendedRedirect, wrongAppRedirect } from './account-access'

const customer: SessionProfile = {
  id: 'user-1',
  role: 'customer',
  status: 'active',
  fullName: 'سارة محمد',
  phone: '+201012345678',
  locale: 'ar',
  inviteCode: 'SARA2345',
}
const target = (profile: SessionProfile | null) => accountRedirect(profile)?.options

describe('accountRedirect', () => {
  it('lets a guest and an active customer stay', () => {
    expect(target(null)).toBeUndefined()
    expect(target(customer)).toBeUndefined()
  })

  it('sends everyone else to the page made for them', () => {
    expect(target({ ...customer, status: 'suspended' })).toMatchObject({ to: '/suspended' })
    expect(target({ ...customer, role: 'driver' })).toMatchObject({ to: '/wrong-app' })
    expect(target({ ...customer, status: 'incomplete' })).toMatchObject({
      to: '/login',
      search: { step: 'profile', redirect: '/account' },
    })
  })
})

describe('suspendedRedirect', () => {
  it('keeps suspended accounts only', () => {
    expect(suspendedRedirect({ ...customer, status: 'suspended' })).toBeUndefined()
    for (const profile of [null, customer, { ...customer, role: 'driver' } as const]) {
      expect(suspendedRedirect(profile)?.options).toMatchObject({ to: '/account' })
    }
  })
})

describe('wrongAppRedirect', () => {
  it('sends an active customer to the account page', () => {
    expect(wrongAppRedirect(customer)?.options).toMatchObject({ to: '/account' })
  })

  it('keeps partners, whom the page signs out, and the guests they become', () => {
    expect(wrongAppRedirect({ ...customer, role: 'driver' })).toBeUndefined()
    expect(wrongAppRedirect(null)).toBeUndefined()
  })
})
