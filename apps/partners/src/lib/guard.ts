import { getAccessDecision, roleHome, type SessionProfile } from '@laffa/shared'
import { type Bootstrap, isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { type AnyRedirect, redirect } from '@tanstack/react-router'

// This only decides what to show. The database protects the data on its own through RLS.

const LOGIN = '/login'
const STATUS_PAGES = {
  pending: '/pending',
  rejected: '/rejected',
  suspended: '/suspended',
  wrong_app: '/wrong-app',
} as const

/** The pages that a sign-in has no reason to come back to. */
const NOT_A_GOAL: readonly string[] = ['/', LOGIN, ...Object.values(STATUS_PAGES)]

const isInside = (pathname: string, area: string) => pathname === area || pathname.startsWith(`${area}/`)

/**
 * Where somebody has to go instead of this address, or null if they may stay. The sign-in page does not
 * ask about itself: it lets somebody who is signed in choose a new password.
 */
export function guardPath(profile: SessionProfile | null, href: string): string | null {
  const pathname = href.replace(/[?#].*/s, '')
  const onlyOn = (page: string, target = page) => (pathname === page ? null : target)
  const decision = getAccessDecision('partners', profile)
  if (!profile || decision === 'guest') {
    // The wrong-app page signs a customer out, and they are a guest from then on.
    if (pathname === LOGIN || pathname === STATUS_PAGES.wrong_app) return null
    return NOT_A_GOAL.includes(pathname) ? LOGIN : `${LOGIN}?redirect=${encodeURIComponent(href)}`
  }
  switch (decision) {
    case 'incomplete':
      return onlyOn(LOGIN, `${LOGIN}?step=profile`)
    case 'ok': {
      const home = roleHome(profile.role)
      return isInside(pathname, home) ? null : home
    }
    default:
      return onlyOn(STATUS_PAGES[decision])
  }
}

/** The `beforeLoad` of every page but the sign-in page. */
export function guard({ context, location }: { context: { bootstrap: Bootstrap }; location: { href: string } }) {
  // The root route shows the connection problem instead of the page.
  if (isAccountUnknown(context.bootstrap)) return
  const target = guardPath(context.bootstrap.profile, location.href)
  if (target) throw redirect({ href: target })
}

/** Where the sign-in page sends whoever is signed in: to the page they wanted, if it is theirs. */
export function leaveLogin(profile: SessionProfile, href: string): AnyRedirect {
  return redirect({ href: guardPath(profile, href) ?? href })
}
