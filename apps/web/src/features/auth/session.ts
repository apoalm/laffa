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

let ownChanges = 0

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
  await dropBootstrapRequests(queryClient)
  try {
    await asOwnChange(() => actions().signOut())
  } catch {
    // The device is signed out even so: only telling the server failed.
  }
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
 */
export function followSession(
  router: Pick<AnyRouter, 'invalidate'>,
  queryClient: QueryClient,
  client: LaffaClient = getBrowserClient(),
): () => void {
  async function follow(userId: string | null) {
    // What this tab is loading may already be the answer.
    await lastRefresh
    const known = queryClient.getQueryData(bootstrapQuery.queryKey)?.profile?.id ?? null
    if (known === userId) return
    resetLogin()
    if (userId) await refreshSession(queryClient)
    else forgetProfile(queryClient)
    await router.invalidate()
  }

  const { data } = client.auth.onAuthStateChange((event, session) => {
    if (ownChanges > 0 || (event !== 'SIGNED_IN' && event !== 'SIGNED_OUT')) return
    void follow(session?.user.id ?? null)
  })
  return () => data.subscription.unsubscribe()
}
