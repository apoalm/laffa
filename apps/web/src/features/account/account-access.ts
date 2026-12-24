import { getAccessDecision, type SessionProfile } from '@laffa/shared'
import { redirect } from '@tanstack/react-router'

// Each function says where a page sends someone it is not for, or undefined if they may stay.

export function accountRedirect(profile: SessionProfile | null) {
  switch (getAccessDecision('customer', profile)) {
    case 'suspended':
      return redirect({ to: '/suspended' })
    case 'wrong_app':
      return redirect({ to: '/wrong-app' })
    case 'incomplete':
      return redirect({ to: '/login', search: { step: 'profile', redirect: '/account' } })
    default:
      return undefined
  }
}

/** The account page sorts out everyone else, such as an account that was restored. */
export function suspendedRedirect(profile: SessionProfile | null) {
  return getAccessDecision('customer', profile) === 'suspended' ? undefined : redirect({ to: '/account' })
}

/** Guests stay: the sign-in page signs partners out before it sends them here. */
export function wrongAppRedirect(profile: SessionProfile | null) {
  return getAccessDecision('customer', profile) === 'ok' ? redirect({ to: '/account' }) : undefined
}
