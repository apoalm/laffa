import { type AuthActions, createAuthActions } from '@laffa/api'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'

import type { Bootstrap } from '../lib/bootstrap'
import {
  bootstrapQuery,
  dropBootstrapRequests,
  forgetProfile,
  refreshBootstrap,
} from '../lib/bootstrap-client'
import { stopPasswordSaves } from '../lib/limited-fetch'
import { getBrowserClient } from '../lib/supabase.browser'
import type { Site } from '../site'
import { resetLogin, useLoginStore } from './login-store'

// Browser only. The server must not use it, because this state is shared by the whole module.

let lastRefresh: Promise<unknown> = Promise.resolve()

/** Loads the account after a sign-in. One at a time, and each call gets an answer newer than itself. */
export function refreshSession(queryClient: QueryClient): Promise<Bootstrap | undefined> {
  const refresh = lastRefresh.then(() => refreshBootstrap(queryClient))
  lastRefresh = refresh
  return refresh
}

/** How often the name step may ask whether another tab has finished the account. */
const ASK_AGAIN_MS = 30_000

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
  const removed = new Promise<void>((resolve) => (onSessionRemoved = resolve))
  // The session is removed first, and then the server is told. That can take long, and nobody needs to
  // wait for it. If it fails, the device is signed out even so.
  await asOwnChange(() => Promise.race([removed, actionsOf(site).signOut().catch(() => {})]))
  forgetProfile(queryClient)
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
 * Follows a sign-in or sign-out made in another tab. Returns a function that stops it.
 * Supabase also announces a sign-in whenever the tab is seen again, so the user decides, not the event.
 */
export function followSession(
  router: Pick<AnyRouter, 'invalidate' | 'state'>,
  queryClient: QueryClient,
  site: Account,
): () => void {
  /** The user of the stored session, or undefined until this tab has heard. Known before the profile loads. */
  let lastUserId: string | null | undefined
  let askedAt = -Infinity
  const profileOf = (page = queryClient.getQueryData(bootstrapQuery.queryKey)) => page?.profile

  /** Everything of the last user goes at once, before anything is asked about the next one. */
  async function takeOver(userId: string | null) {
    stopPasswordSaves()
    resetLogin()
    useLoginStore.setState({ takenOver: userId !== null })
    forgetProfile(queryClient, userId !== null)
    await router.invalidate()
    if (!userId) return
    await refreshSession(queryClient)
    await router.invalidate()
  }

  /** The user is the same, but their profile may be missing or old. */
  async function catchUp() {
    // What this tab is loading may already be the answer.
    await lastRefresh
    const known = profileOf()
    if (known) {
      // Another tab may have finished this account. The name step here would replace its password.
      const { pathname, search } = router.state.location
      const isNameStep = pathname === '/login' && search.step === 'profile'
      if (known.status !== 'incomplete' || !isNameStep || Date.now() - askedAt < ASK_AGAIN_MS) return
      askedAt = Date.now()
    }
    const page = await refreshSession(queryClient)
    if (known && page?.profile?.status === 'incomplete') return
    await router.invalidate()
    if (router.state.location.pathname !== '/login') resetLogin()
  }

  const { data } = clientOf(site).auth.onAuthStateChange((event, session) => {
    const userId = session?.user.id ?? null
    const page = queryClient.getQueryData(bootstrapQuery.queryKey)
    // On a page load Supabase announces the stored session as SIGNED_IN, and only then as INITIAL_SESSION.
    // If the profile did not load, that first event is how this tab learns its own user.
    const isFirstNews = lastUserId === undefined && page?.incomplete && !page.profile
    const isOther = !isFirstNews && userId !== (page?.profile?.id ?? lastUserId ?? null)
    if (event === 'INITIAL_SESSION') lastUserId = userId
    if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return
    lastUserId = userId
    if (ownChanges > 0) {
      if (!userId) onSessionRemoved?.()
    } else if (isOther) void takeOver(userId)
    else if (userId) void catchUp()
  })
  return () => data.subscription.unsubscribe()
}
