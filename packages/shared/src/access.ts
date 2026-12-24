import type { Locale } from './locale'

export type AppRole = 'customer' | 'merchant' | 'driver' | 'craftsman' | 'admin'
/** The roles people can sign up with. The database makes admins. */
export type SignUpRole = Exclude<AppRole, 'admin'>
export type AccountStatus = 'incomplete' | 'pending' | 'active' | 'rejected' | 'suspended'

export type SessionProfile = {
  id: string
  role: AppRole
  status: AccountStatus
  fullName: string | null
  phone: string | null
  locale: Locale | null
  inviteCode: string
}

/** Which web app is asking: the customer site or the partners site. */
export type Surface = 'customer' | 'partners'

export type AccessDecision =
  | 'guest'
  | 'incomplete'
  | 'wrong_app'
  | 'suspended'
  | 'pending'
  | 'rejected'
  | 'ok'

/** Decides what to show only. The database enforces access on its own through RLS. */
export function getAccessDecision(
  surface: Surface,
  profile: SessionProfile | null,
): AccessDecision {
  if (!profile) return 'guest'
  if (profile.status === 'suspended') return 'suspended'
  if (profile.status === 'incomplete') return 'incomplete'
  if ((profile.role === 'customer') !== (surface === 'customer')) return 'wrong_app'
  if (profile.status === 'pending') return 'pending'
  if (profile.status === 'rejected') return 'rejected'
  return 'ok'
}

const ROLE_HOMES = {
  customer: '/',
  merchant: '/merchant',
  driver: '/driver',
  craftsman: '/craftsman',
  admin: '/admin',
} as const satisfies Record<AppRole, string>

export function roleHome(role: AppRole): (typeof ROLE_HOMES)[AppRole] {
  return ROLE_HOMES[role]
}
