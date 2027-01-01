import { type AuthActions, createAuthActions } from '@laffa/api'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'

import { type Bootstrap, isAccountUnknown } from '../lib/bootstrap'
import {
  bootstrapQuery,
  dropBootstrapRequests,
  forgetProfile,
  refreshBootstrap,
} from '../lib/bootstrap-client'
import { stopPasswordSaves } from '../lib/limited-fetch'
import { getBrowserClient } from '../lib/supabase.browser'
import { storedUser } from '../push/account'
import { dropPushDevice } from '../push/device'
import type { Site } from '../site'
import { isLoginPage } from './login-page'
import { resetLogin, useLoginStore } from './login-store'

// Browser only. The server must not use it, because this state is shared by the whole module.

let lastRefresh: Promise<unknown> = Promise.resolve()

/** Loads the account after a sign-in. One at a time, and each call gets an answer newer than itself. */
export function refreshSession(queryClient: QueryClient): Promise<Bootstrap | undefined> {
  const refresh = lastRefresh.then(() => refreshBootstrap(queryClient))
  lastRefresh = refresh
  return refresh
}

/** How often a tab that is seen again may ask for the profile it has. */
const ASK_AGAIN_MS = 60_000
/** The same on the name step, where another tab may have finished the account. */
const ASK_AGAIN_ON_NAME_STEP_MS = 30_000

let ownChanges = 0
/** Called when this tab's own sign-out has removed the session. */
let onSessionRemoved: (() => void) | undefined

/** Supabase announces a sign-in or sign-out before the call that made it returns. */
async function asOwnChange<T>(change: () => Promise<T>): Promise<T> {
  ownChanges += 1
  try {
    return await change()
  } finally {
    ownChanges -= 1
  }
}

type Account = Pick<Site, 'supabase'>
const clientOf = (site: Account) => getBrowserClient(site.supabase())
const actionsOf = (site: Account) => createAuthActions(clientOf(site))

/** Signs out this device, and never rejects. Navigate or invalidate the router afterwards. */
export async function signOutThisDevice(queryClient: QueryClient, site: Account): Promise<void> {
  stopPasswordSaves()
  // Forgotten first, so that nothing loads the profile again while the server is being told.
  forgetProfile(queryClient)
  await dropBootstrapRequests(queryClient)
  // Done by the browser itself, so that it also works without a connection.
  const quiet = dropPushDevice()
  const removed = new Promise<void>((resolve) => (onSessionRemoved = resolve))
  // The session is removed first, and then the server is told. That can take long, and nobody needs to
  // wait for it. If it fails, the device is signed out even so.
  await asOwnChange(() => Promise.race([removed, actionsOf(site).signOut().catch(() => {})]))
  forgetProfile(queryClient)
  // The next one to sign in here starts without it.
  await quiet
}

/** The actions for the sign-in form. The client is created on the first use, never on the server. */
export function createSessionActions(queryClient: QueryClient, site: Account): AuthActions {
  const actions = () => actionsOf(site)
  return {
    checkPhone: (phone) => actions().checkPhone(phone),
    sendCode: (phone, options) => actions().sendCode(phone, options),
    verifyCode: (input) => asOwnChange(() => actions().verifyCode(input)),
    signIn: (input) => asOwnChange(() => actions().signIn(input)),
    setPassword: (input) => actions().setPassword(input),
    completeRegistration: (input) => actions().completeRegistration(input),
    signOut: () => signOutThisDevice(queryClient, site),
  }
}

/**
 * Follows a sign-in or sign-out made in another tab, and a change of the account made by the admin.
 * Returns a function that stops it. Whenever the tab is seen again, Supabase announces a sign-in too, or
 * a new token if the old one has run out. So the user decides what happened, not the event.
 */
export function followSession(
  router: Pick<AnyRouter, 'invalidate' | 'state' | 'getMatchedRoutes'>,
  queryClient: QueryClient,
  site: Account,
): () => void {
  /** The user of the stored session, or undefined until this tab has heard. Known before the profile loads. */
  let lastUserId: string | null | undefined
  let askedAt = -Infinity
  const openedAt = Date.now()
  const profileOf = (page = queryClient.getQueryData(bootstrapQuery.queryKey)) => page?.profile

  /** Everything of the last user goes at once, before anything is asked about the next one. */
  async function takeOver(userId: string | null) {
    stopPasswordSaves()
    resetLogin()
    useLoginStore.setState({ takenOver: userId !== null, loadingAccount: userId !== null })
    forgetProfile(queryClient, userId !== null)
    // Unless it is theirs: a tab that was asleep hears of them late, and first of all that the last one left.
    void dropPushDevice(userId ?? (() => storedUser(clientOf(site))))
    await router.invalidate()
    if (!userId) return
    await refreshSession(queryClient)
    await router.invalidate()
    // Unless yet another user has followed, whose account is still loading.
    if (!lastUserId || lastUserId === userId) useLoginStore.setState({ loadingAccount: false })
  }

  /** The user is the same, but their profile may be missing or old. */
  async function catchUp() {
    // What this tab is loading may already be the answer.
    await lastRefresh
    const known = profileOf()
    if (known) {
      // If another tab has finished this account, the name step here would replace its password.
      const isNameStep = isLoginPage(router) && router.state.location.search.step === 'profile'
      const wait = isNameStep
        ? askedAt + ASK_AGAIN_ON_NAME_STEP_MS
        : Math.max(askedAt, openedAt) + ASK_AGAIN_MS
      if (Date.now() < wait || document.visibilityState !== 'visible') return
      askedAt = Date.now()
    }
    const page = await refreshSession(queryClient)
    // An equal profile keeps its identity in the cache. Then the page stays as it is.
    if (known && page?.profile === known) return
    await router.invalidate()
    if (!isLoginPage(router)) resetLogin()
  }

  const { data } = clientOf(site).auth.onAuthStateChange((event, session) => {
    const userId = session?.user.id ?? null
    const page = queryClient.getQueryData(bootstrapQuery.queryKey)
    // On a page load Supabase announces the stored session as SIGNED_IN, and only then as INITIAL_SESSION.
    // If the profile did not load, that first event is how this tab learns its own user.
    const isFirstNews = lastUserId === undefined && page && isAccountUnknown(page)
    const isOther = !isFirstNews && userId !== (page?.profile?.id ?? lastUserId ?? null)
    if (event === 'INITIAL_SESSION') lastUserId = userId
    if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT' && event !== 'TOKEN_REFRESHED') return
    lastUserId = userId
    if (ownChanges > 0) {
      if (!userId) onSessionRemoved?.()
    } else if (isOther) void takeOver(userId)
    else if (userId) void catchUp()
  })
  return () => data.subscription.unsubscribe()
}
