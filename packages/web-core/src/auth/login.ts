import { AppError, getAccessDecision, type SessionProfile } from '@laffa/shared'
import type { LoginFlowProps } from '@laffa/ui/auth/login-flow'
import type { QueryClient } from '@tanstack/react-query'
import type { AnyRouter } from '@tanstack/react-router'

import type { Site } from '../site'
import { type LoginSearch, planStepChange } from './login-page'
import { resetLogin, useLoginStore } from './login-store'
import { createSessionActions, refreshSession, signOutThisDevice } from './session'

type Login = Pick<LoginFlowProps, 'actions' | 'onStepChange' | 'onVerified' | 'onAuthenticated'>

/** What the sign-in form does on this site. `loginRedirect` then decides what the page shows. */
export function createLogin(router: AnyRouter, queryClient: QueryClient, site: Site): Login {
  /** The sign-in page this visitor is on, or undefined if they left it. */
  function currentPage() {
    const { pathname, search, state } = router.state.location
    if (pathname !== '/login') return undefined
    return { step: search.step ?? 'welcome', trail: state.loginTrail ?? [] }
  }

  /** Goes back in the history and waits for the page there. */
  function go(pages: number): Promise<void> {
    return new Promise((resolve) => {
      const stop = router.subscribe('onResolved', () => {
        stop()
        resolve()
      })
      router.history.go(pages)
    })
  }

  /** Drops the steps from the history. The first one then leads to whatever is right by now. */
  async function closeSteps() {
    const page = currentPage()
    if (!page) return router.invalidate()
    if (page.trail.length > 0) return go(-page.trail.length)
    await router.navigate({ to: '/login', search: ({ redirect }: LoginSearch) => ({ redirect }), replace: true })
  }

  async function loadProfile(): Promise<{ profile: SessionProfile; incomplete: boolean }> {
    const page = await refreshSession(queryClient)
    if (page?.profile) return { profile: page.profile, incomplete: page.incomplete }
    // A null profile means a guest only if everything loaded.
    throw new AppError(!page || page.incomplete ? 'network' : 'not_authenticated')
  }

  async function finish(profile: SessionProfile) {
    if (getAccessDecision(site.surface, profile) === 'wrong_app') {
      await signOutThisDevice(queryClient, site)
      await router.navigate({ to: '/wrong-app', replace: true })
    } else {
      useLoginStore.setState({ choosingPassword: false })
      await closeSteps()
    }
    resetLogin()
  }

  return {
    actions: {
      ...createSessionActions(queryClient, site),
      async signOut() {
        await signOutThisDevice(queryClient, site)
        useLoginStore.setState({ choosingPassword: false })
        // Elsewhere the page may already show the account.
        if (!currentPage()) await router.invalidate()
      },
    },

    onStepChange(next) {
      const page = currentPage()
      if (!page) return
      const plan = planStepChange(page.step, page.trail, next)
      if ('go' in plan) return router.history.go(plan.go)
      void router.navigate({
        to: '/login',
        search: ({ redirect }: LoginSearch) => ({ redirect, step: next }),
        replace: plan.replace,
        state: { loginTrail: plan.trail },
      })
    },

    async onVerified(next) {
      // Set first: if the account loads late, the page still asks for the new password.
      if (next === 'new-password') useLoginStore.setState({ choosingPassword: true })
      const { profile } = await loadProfile()
      if (next === 'profile' && profile.status !== 'incomplete') return finish(profile)
      await closeSteps()
    },

    async onAuthenticated() {
      const { profile, incomplete } = await loadProfile()
      // This is the profile from before the registration, which did not load again.
      if (incomplete && profile.status === 'incomplete') throw new AppError('network')
      await finish(profile)
    },
  }
}
