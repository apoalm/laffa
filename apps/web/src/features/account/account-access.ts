import { getAccessDecision, type SessionProfile } from '@laffa/shared'
import { type AnyRedirect, redirect } from '@tanstack/react-router'

/** Where the sign-in page sends whoever is signed in. */
export function leaveLogin(profile: SessionProfile, href: string): AnyRedirect {
  switch (getAccessDecision('customer', profile)) {
    case 'suspended':
      return redirect({ to: '/suspended' })
    case 'wrong_app':
      return redirect({ to: '/wrong-app' })
    default:
      return redirect({ href })
  }
}

// Each function below says where a page sends someone it is not for, or undefined if they may stay.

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

/** Partners stay, and the page signs them out. Guests stay, because that is what they are from then on. */
export function wrongAppRedirect(profile: SessionProfile | null) {
  return getAccessDecision('customer', profile) === 'ok' ? redirect({ to: '/account' }) : undefined
}
