import type { SessionProfile } from '@laffa/shared'
import { describe, expect, it } from 'vitest'

import type { Bootstrap } from '../../lib/bootstrap'
import { loginRedirect, planStepChange } from './login-page'

const profile: SessionProfile = {
  id: 'user-1',
  role: 'customer',
  status: 'active',
  fullName: 'سارة محمد',
  phone: '+201012345678',
  locale: 'ar',
  inviteCode: 'SARA2345',
}
const nobody = { phone: null, choosingPassword: false, takenOver: false }
const withPhone = { ...nobody, phone: '+201012345678' }

type Input = Parameters<typeof loginRedirect>[0]
const target = (
  search: Input['search'],
  { profile = null, incomplete = false, login = nobody }: Partial<Pick<Bootstrap, 'profile' | 'incomplete'>> & Partial<Pick<Input, 'login'>> = {},
) => loginRedirect({ search, bootstrap: { profile, incomplete }, login, trail: [] })?.options

describe('loginRedirect', () => {
  it('lets a guest see the steps that have what they need', () => {
    expect(target({})).toBeUndefined()
    expect(target({ step: 'welcome' })).toBeUndefined()
    expect(target({ step: 'phone' })).toBeUndefined()
    expect(target({ step: 'code' }, { login: withPhone })).toBeUndefined()
  })

  it('sends a step without its data to the phone step, and keeps the way back', () => {
    for (const step of ['password', 'code', 'forgot', 'profile', 'new-password'] as const) {
      expect(target({ step, redirect: '/account' })).toMatchObject({
        to: '/login',
        search: { step: 'phone', redirect: '/account' },
        replace: true,
      })
    }
  })

  it('sends an unfinished account to the profile step', () => {
    const incomplete = { profile: { ...profile, status: 'incomplete' } as const }
    expect(target({}, incomplete)).toMatchObject({ to: '/login', search: { step: 'profile' } })
    expect(target({ step: 'profile' }, incomplete)).toBeUndefined()
  })

  it('sends whoever is signed in to where they came from', () => {
    expect(target({ redirect: '/account?tab=1' }, { profile })).toMatchObject({ href: '/account?tab=1' })
    expect(target({ step: 'phone' }, { profile })).toMatchObject({ href: '/' })
    expect(target({ redirect: 'https://evil.com' }, { profile })).toMatchObject({ href: '/' })
  })

  it('sends the others to the page made for them', () => {
    expect(target({}, { profile: { ...profile, status: 'suspended' } })).toMatchObject({ to: '/suspended' })
    expect(target({}, { profile: { ...profile, role: 'driver', status: 'pending' } })).toMatchObject({ to: '/wrong-app' })
  })

  it('leaves whoever is signed in on the new password step', () => {
    expect(target({ step: 'new-password' }, { profile })).toBeUndefined()
  })

  it('leads to the new password from every step, after the code for it', () => {
    const login = { ...withPhone, choosingPassword: true }
    for (const step of ['welcome', 'phone', 'forgot'] as const) {
      expect(target({ step }, { profile, login })).toMatchObject({ search: { step: 'new-password' } })
    }
    // Without a session there is nothing to change.
    expect(target({ step: 'phone' }, { login })).toBeUndefined()
  })

  it('does not take a profile that did not load for a guest', () => {
    expect(target({ step: 'profile' }, { incomplete: true })).toBeUndefined()
    expect(target({ step: 'new-password' }, { incomplete: true })).toBeUndefined()
    expect(target({ step: 'code' }, { incomplete: true })).toMatchObject({ search: { step: 'phone' } })
  })
})

describe('after another user signed in', () => {
  const login = { ...withPhone, takenOver: true }

  it('drops the step until their account loads', () => {
    expect(target({ step: 'new-password', redirect: '/account' }, { incomplete: true, login })).toMatchObject({
      to: '/login',
      search: { redirect: '/account' },
      replace: true,
    })
    expect(target({ redirect: '/account' }, { incomplete: true, login })).toBeUndefined()
  })

  it('shows a guest the form, if they turn out to be signed out again', () => {
    expect(target({}, { login })).toBeUndefined()
  })
})

describe('planStepChange', () => {
  it('adds a page to the history on the way forward', () => {
    expect(planStepChange('welcome', [], 'phone')).toEqual({ replace: false, trail: ['welcome'] })
    expect(planStepChange('phone', ['welcome'], 'code')).toEqual({ replace: false, trail: ['welcome', 'phone'] })
  })

  it('goes back in the history to a step that is there', () => {
    expect(planStepChange('phone', ['welcome'], 'welcome')).toEqual({ go: -1 })
    expect(planStepChange('forgot', ['welcome', 'phone', 'password'], 'phone')).toEqual({ go: -2 })
  })

  it('replaces the page on the way back to a step that is not there', () => {
    expect(planStepChange('phone', [], 'welcome')).toEqual({ replace: true, trail: [] })
    expect(planStepChange('new-password', [], 'phone')).toEqual({ replace: true, trail: [] })
  })
})
