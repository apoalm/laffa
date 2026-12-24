import { type AuthActions, createAuthActions, type LaffaClient } from '@laffa/api'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'

import type { Bootstrap } from '../../lib/bootstrap'
import {
  bootstrapQuery,
  dropBootstrapRequests,
  forgetProfile,
  refreshBootstrap,
} from '../../lib/bootstrap-client'
import { stopPasswordSaves } from '../../lib/limited-fetch'
import { getBrowserClient } from '../../lib/supabase.browser'
import { resetLogin } from './login-store'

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

/** Supabase announces a change before the call that made it returns. */
async function asOwnChange<T>(change: () => Promise<T>): Promise<T> {
  ownChanges += 1
  try {
    return await change()
  } finally {
    ownChanges -= 1
  }
}

const actions = () => createAuthActions(getBrowserClient())

/** Signs out this device, and never rejects. Navigate or invalidate the router afterwards. */
export async function signOutThisDevice(queryClient: QueryClient): Promise<void> {
  // Forgotten first, so that nothing loads the profile again while the server is being told.
  forgetProfile(queryClient)
  await dropBootstrapRequests(queryClient)
  stopPasswordSaves()
  const removed = new Promise<void>((resolve) => (onSessionRemoved = resolve))
  // The session is removed first, and then the server is told. That can take long, and nobody needs to
  // wait for it. If it fails, the device is signed out even so.
  await asOwnChange(() => Promise.race([removed, actions().signOut().catch(() => {})]))
  forgetProfile(queryClient)
}

/** The actions for the sign-in form. The client is created on the first use, never on the server. */
export function createSessionActions(queryClient: QueryClient): AuthActions {
  return {
    checkPhone: (phone) => actions().checkPhone(phone),
    sendCode: (phone, options) => actions().sendCode(phone, options),
    verifyCode: (input) => asOwnChange(() => actions().verifyCode(input)),
    signIn: (input) => asOwnChange(() => actions().signIn(input)),
    setPassword: (password) => asOwnChange(() => actions().setPassword(password)),
    completeRegistration: (input) => actions().completeRegistration(input),
    signOut: () => signOutThisDevice(queryClient),
  }
}

/**
 * Follows a sign-in or sign-out made in another tab. Returns a function that stops it.
 * Supabase also announces a sign-in whenever the tab is seen again, so the user decides, not the event.
 *
 * On the name step, the account is asked for again when the tab is seen again: another tab may have
 * finished it, and the form here would then replace its password.
 */
export function followSession(
  router: Pick<AnyRouter, 'invalidate' | 'state'>,
  queryClient: QueryClient,
  client: LaffaClient = getBrowserClient(),
): () => void {
  /** Who is signed in as far as this tab has heard. Known before the profile loads. */
  let lastUserId: string | null = null
  let askedAt = -Infinity
  const mayAsk = () => {
    const { pathname, search } = router.state.location
    return pathname === '/login' && search.step === 'profile' && Date.now() - askedAt >= ASK_AGAIN_MS
  }

  async function follow(userId: string | null) {
    // What this tab is loading may already be the answer.
    await lastRefresh
    const before = queryClient.getQueryData(bootstrapQuery.queryKey)
    const known = before?.profile
    if ((known?.id ?? null) === userId) {
      if (known?.status !== 'incomplete' || !mayAsk()) return
      askedAt = Date.now()
      const after = await refreshSession(queryClient)
      if (after?.profile?.status !== 'incomplete') await router.invalidate()
      return
    }

    // A profile that did not load is not another user: what the form knows is still about this one.
    const isUnknown = !known && before?.incomplete
    const isNew = lastUserId ? userId !== lastUserId : !isUnknown
    if (isNew) resetLogin()
    lastUserId = userId
    if (userId) await refreshSession(queryClient)
    else forgetProfile(queryClient)
    await router.invalidate()
    if (router.state.location.pathname !== '/login') resetLogin()
  }

  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT') return
    const userId = session?.user.id ?? null
    if (ownChanges === 0) return void follow(userId)
    lastUserId = userId
    if (!userId) onSessionRemoved?.()
  })
  return () => data.subscription.unsubscribe()
}
