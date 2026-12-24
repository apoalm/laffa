import { getAccessDecision, type SessionProfile } from '@laffa/shared'
import { redirect } from '@tanstack/react-router'

/** Where the account page sends someone it is not for, or undefined if they may stay. */
export function accountRedirect(profile: SessionProfile | null) {
  switch (getAccessDecision('customer', profile)) {
    case 'suspended':
      return redirect({ to: '/suspended' })
    case 'wrong_app':
      return redirect({ to: '/wrong-app' })
    case 'incomplete':
      return redirect({ to: '/login', search: { step: 'profile' } })
    default:
      return undefined
  }
}
