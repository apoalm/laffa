import type { AccountStatus, AppRole, SessionProfile } from '@laffa/shared'
import { describe, expect, it } from 'vitest'

import { guardPath, leaveLogin } from './guard'

const ROLES = ['customer', 'merchant', 'driver', 'craftsman', 'admin'] as const
const STATUSES = ['incomplete', 'pending', 'active', 'rejected', 'suspended'] as const

const account = (role: AppRole, status: AccountStatus): SessionProfile => ({
  id: 'user-1',
  role,
  status,
  fullName: 'منى سعيد',
  phone: '+201012345678',
  locale: 'ar',
  inviteCode: 'MONA2345',
})

describe('guardPath', () => {
  it.each([
    [null, '/merchant', '/login?redirect=%2Fmerchant'],
    [null, '/merchant/orders', '/login?redirect=%2Fmerchant%2Forders'],
    [null, '/merchant?tab=1&q=a b', '/login?redirect=%2Fmerchant%3Ftab%3D1%26q%3Da%20b'],
    [null, '/login', null],
    // Nothing to come back to.
    [null, '/', '/login'],
    [null, '/pending', '/login'],
    [null, '/pending?from=sms', '/login'],
    // What a customer is after this site has signed them out.
    [null, '/wrong-app', null],
    [account('merchant', 'active'), '/', '/merchant'],
    [account('merchant', 'active'), '/merchant', null],
    [account('merchant', 'active'), '/merchant/orders', null],
    [account('merchant', 'active'), '/merchant?tab=1', null],
    [account('merchant', 'active'), '/admin', '/merchant'],
    [account('merchant', 'active'), '/merchantx', '/merchant'],
    [account('merchant', 'active'), '/login', '/merchant'],
    [account('merchant', 'active'), '/wrong-app', '/merchant'],
    [account('admin', 'active'), '/admin/settings', null],
    [account('admin', 'active'), '/merchant', '/admin'],
    [account('driver', 'active'), '/pending', '/driver'],
    [account('driver', 'pending'), '/driver', '/pending'],
    [account('driver', 'pending'), '/pending', null],
    [account('driver', 'pending'), '/rejected', '/pending'],
    [account('driver', 'rejected'), '/driver', '/rejected'],
    [account('driver', 'rejected'), '/rejected', null],
    [account('driver', 'suspended'), '/driver', '/suspended'],
    [account('driver', 'suspended'), '/suspended', null],
    [account('craftsman', 'incomplete'), '/craftsman', '/login?step=profile'],
    [account('craftsman', 'incomplete'), '/login', null],
    [account('customer', 'active'), '/merchant', '/wrong-app'],
    [account('customer', 'active'), '/wrong-app', null],
  ])('%o on %s goes to %s', (profile, path, expected) => {
    expect(guardPath(profile, path)).toBe(expected)
  })

  const everybody = [null, ...ROLES.flatMap((role) => STATUSES.map((status) => account(role, status)))]
  const paths = ['/', '/login', '/pending', '/rejected', '/suspended', '/wrong-app', '/customer']
  for (const role of ROLES.slice(1)) paths.push(`/${role}`, `/${role}/orders`, `/${role}x`, `/${role}/`)

  it('lets everybody stay where it sends them, so it never loops', () => {
    for (const profile of everybody) {
      for (const path of paths) {
        const target = guardPath(profile, path)
        if (target) expect(guardPath(profile, target.split('?')[0]!), `${target} from ${path}`).toBeNull()
      }
    }
  })
})

describe('leaveLogin', () => {
  const target = (profile: SessionProfile, href: string) => leaveLogin(profile, href).options.href

  it('goes back to a page of their own, with its filters', () => {
    expect(target(account('merchant', 'active'), '/merchant/orders?status=new#top')).toBe('/merchant/orders?status=new#top')
  })

  it('never goes to the area of another role, or into an area before approval', () => {
    expect(target(account('driver', 'active'), '/merchant/orders?status=new')).toBe('/driver')
    expect(target(account('driver', 'active'), '/')).toBe('/driver')
    expect(target(account('driver', 'pending'), '/driver?tab=1')).toBe('/pending')
    expect(target(account('customer', 'active'), '/admin')).toBe('/wrong-app')
  })
})
