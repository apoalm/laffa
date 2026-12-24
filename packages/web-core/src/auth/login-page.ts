import { LOGIN_STEPS, type LoginStep, resolveLoginStep, safeRedirect } from '@laffa/shared'
import { type AnyRouter, redirect } from '@tanstack/react-router'
import { z } from 'zod'

import { type Bootstrap, isAccountUnknown } from '../lib/bootstrap'
import type { Site } from '../site'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The sign-in steps right under this page in the history, oldest first. */
    loginTrail?: LoginStep[]
  }
}

/** A value that does not belong is dropped, so an old or edited link still opens the page. */
export const loginSearchSchema = z.object({
  step: z.enum(LOGIN_STEPS).optional().catch(undefined),
  redirect: z.string().optional().catch(undefined),
})
export type LoginSearch = z.infer<typeof loginSearchSchema>

/** Asks the routes, because they also take /Login and /login/. */
export const isLoginPage = (router: Pick<AnyRouter, 'state' | 'getMatchedRoutes'>) =>
  router.getMatchedRoutes(router.state.location.pathname)[2]?.id === '/login'

/** True if somebody is signed in, or has to be for this step, and their profile did not load. */
export const isProfileUnknown = ({ search, bootstrap, login }: Omit<LoginVisit, 'trail' | 'site'>) =>
  isAccountUnknown(bootstrap) &&
  (login.takenOver || search.step === 'profile' || search.step === 'new-password')

type LoginVisit = {
  search: LoginSearch
  bootstrap: Pick<Bootstrap, 'profile' | 'profileKnown'>
  login: { phone: string | null; choosingPassword: boolean; takenOver: boolean }
  trail: LoginStep[] | undefined
  site: Pick<Site, 'leaveLogin'>
}

/** Where the sign-in page sends this visitor, or undefined if the step in the URL is the right one. */
export function loginRedirect(visit: LoginVisit) {
  const { search, bootstrap, login, trail, site } = visit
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
    return site.leaveLogin(profile, safeRedirect(search.redirect))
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
