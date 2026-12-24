import { getAccessDecision, LOGIN_STEPS, type LoginStep, resolveLoginStep, safeRedirect } from '@laffa/shared'
import { redirect } from '@tanstack/react-router'

import type { Bootstrap } from '../../lib/bootstrap'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The sign-in steps right under this page in the history, oldest first. */
    loginTrail?: LoginStep[]
  }
}

export type LoginSearch = { step?: LoginStep; redirect?: string }

/** True if somebody is signed in, or has to be for this step, and their profile did not load. */
export const isProfileUnknown = ({ search, bootstrap, login }: Omit<LoginVisit, 'trail'>) =>
  bootstrap.incomplete &&
  !bootstrap.profile &&
  (login.takenOver || search.step === 'profile' || search.step === 'new-password')

type LoginVisit = {
  search: LoginSearch
  bootstrap: Pick<Bootstrap, 'profile' | 'incomplete'>
  login: { phone: string | null; choosingPassword: boolean; takenOver: boolean }
  trail: LoginStep[] | undefined
}

/** Where the sign-in page sends this visitor, or undefined if the step in the URL is the right one. */
export function loginRedirect(visit: LoginVisit) {
  const { search, bootstrap, login, trail } = visit
  const { profile } = bootstrap
  if (isProfileUnknown(visit)) {
    // The step was the last user's. The next one starts without it.
    if (!login.takenOver || !search.step) return undefined
    return redirect({ to: '/login', search: { redirect: search.redirect }, replace: true, state: { loginTrail: trail } })
  }

  const requested = search.step ?? 'welcome'
  const step = resolveLoginStep(profile && login.choosingPassword ? 'new-password' : requested, {
    phone: login.phone,
    profile,
  })

  if (profile && step !== 'profile' && step !== 'new-password') {
    switch (getAccessDecision('customer', profile)) {
      case 'suspended':
        return redirect({ to: '/suspended' })
      case 'wrong_app':
        return redirect({ to: '/wrong-app' })
      default:
        return redirect({ href: safeRedirect(search.redirect) })
    }
  }
  if (step === requested) return undefined
  return redirect({ to: '/login', search: { ...search, step }, replace: true, state: { loginTrail: trail } })
}

/**
 * How to move between steps so that the browser's back button does the same as the arrow on the page:
 * forward adds a page, and going back returns to the page that is already there.
 */
export function planStepChange(
  from: LoginStep,
  trail: LoginStep[],
  to: LoginStep,
): { go: number } | { replace: boolean; trail: LoginStep[] } {
  const index = trail.lastIndexOf(to)
  if (index >= 0) return { go: index - trail.length }
  const isBack = LOGIN_STEPS.indexOf(to) < LOGIN_STEPS.indexOf(from)
  return isBack ? { replace: true, trail } : { replace: false, trail: [...trail, from] }
}
