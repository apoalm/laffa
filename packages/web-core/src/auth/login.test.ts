// @vitest-environment jsdom
import type { AccountStatus, AppRole, LoginStep, SessionProfile } from '@laffa/shared'
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Bootstrap } from '../lib/bootstrap'
import { bootstrapQuery } from '../lib/bootstrap-client'
import { createQueryClient } from '../lib/query-client'
import type { RouterContext, Site } from '../site'
import { createLogin } from './login'
import { loginRedirect, loginSearchSchema } from './login-page'
import { resetLogin, useLoginStore } from './login-store'
import { followSession } from './session'

type Listener = (event: string, session: { user: { id: string } } | null) => void
const mocks = vi.hoisted(() => ({
  getBootstrap: vi.fn<() => Promise<Bootstrap>>(),
  auth: {
    signOut: vi.fn(),
    signInWithPassword: vi.fn(),
    verifyOtp: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
}))
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => ({ auth: mocks.auth }) }))

const PHONE = '+201012345678'
const account = (status: AccountStatus, role: AppRole = 'customer', id = 'user-1'): SessionProfile => ({
  id,
  role,
  status,
  fullName: 'سارة',
  phone: PHONE,
  locale: 'ar',
  inviteCode: 'SARA2345',
})
const answer = (profile: SessionProfile | null, incomplete = false): Bootstrap => ({
  locale: 'ar',
  supportPhone: null,
  profile,
  settingsKnown: !incomplete,
  profileKnown: !incomplete || profile !== null,
})

/** A site without rules of its own: whoever has signed in goes where they wanted. */
const site: Site = {
  surface: 'customer',
  home: '/',
  supabase: () => ({ url: '', publishableKey: '', cookieName: '' }),
  pushKey: () => undefined,
  isHeard: () => false,
  getBootstrap: mocks.getBootstrap,
  setLocale: vi.fn(),
  leaveLogin: (_, href) => redirect({ href }),
}

function createTestRouter(initialEntries: string[]) {
  const root = createRootRouteWithContext<RouterContext>()({
    beforeLoad: async ({ context }) => ({ bootstrap: await context.queryClient.ensureQueryData(bootstrapQuery) }),
  })
  const loginRoute = createRoute({
    getParentRoute: () => root,
    path: '/login',
    validateSearch: loginSearchSchema,
    beforeLoad({ context, search, location }) {
      const target = loginRedirect({
        search,
        bootstrap: context.bootstrap,
        login: useLoginStore.getState(),
        trail: location.state.loginTrail,
        site: context.site,
      })
      if (target) throw target
    },
  })
  const pages = ['/', '/account', '/wrong-app'].map((path) => createRoute({ getParentRoute: () => root, path }))
  return createRouter({
    routeTree: root.addChildren([loginRoute, ...pages]),
    context: { queryClient: createQueryClient(site), site },
    history: createMemoryHistory({ initialEntries }),
  })
}

let router: ReturnType<typeof createTestRouter>
let login: ReturnType<typeof createLogin>
let emit: Listener
let stopFollowing: () => void
const cached = () => router.options.context.queryClient.getQueryData(bootstrapQuery.queryKey)
const href = () => router.state.location.href
const step = () => (router.state.location.search as { step?: LoginStep }).step

/** Opens the site at these addresses, one after the other. */
async function open(...entries: string[]) {
  router = createTestRouter(entries)
  router.history.subscribe(() => router.load())
  const { queryClient } = router.options.context
  login = createLogin(router, queryClient, site)
  stopFollowing = followSession(router, queryClient, site)
  emit = mocks.auth.onAuthStateChange.mock.lastCall?.[0] as Listener
  await router.load()
}

/** Waits for the last navigation to end. */
const settle = () => vi.waitFor(() => {
  expect(router.state.status).toBe('idle')
  expect(router.state.isLoading).toBe(false)
})
async function change(next: LoginStep) {
  login.onStepChange(next)
  await vi.waitFor(() => expect(step() ?? 'welcome').toBe(next))
  await settle()
}
async function back() {
  router.history.back()
  await new Promise((resolve) => setTimeout(resolve, 10))
  await settle()
}

beforeEach(() => {
  vi.resetAllMocks()
  resetLogin()
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null })
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  mocks.getBootstrap.mockResolvedValue(answer(null))
})
afterEach(() => stopFollowing())

describe('the steps in the history', () => {
  it('go forward one page at a time, and back without growing', async () => {
    await open('/account', '/login?redirect=%2Faccount')
    await change('phone')
    useLoginStore.setState({ phone: PHONE })
    await change('password')
    const length = router.history.length
    await change('phone')
    await change('welcome')
    expect(router.history.length).toBe(length)
    expect(href()).toContain('redirect=%2Faccount')
    await back()
    expect(href()).toBe('/account')
  })

  it('never show a step without its data', async () => {
    await open('/login?step=code')
    expect(step()).toBe('phone')
  })
})

describe('after a sign-in', () => {
  async function atPassword() {
    await open('/', '/account', '/login?redirect=%2Faccount')
    await change('phone')
    useLoginStore.setState({ phone: PHONE })
    await change('password')
  }

  it('leaves for the page it started from, and back does not return to the form', async () => {
    await atPassword()
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onAuthenticated()
    expect(href()).toBe('/account')
    expect(useLoginStore.getState().phone).toBeNull()
    await back()
    expect(href()).toBe('/account')
    await back()
    expect(href()).toBe('/')
  })

  it.each(['answers', 'fails'])('signs a partner out, also when that %s, and says where to go', async (result) => {
    if (result === 'fails') mocks.auth.signOut.mockRejectedValue(new Error('network'))
    await atPassword()
    mocks.getBootstrap.mockResolvedValue(answer(account('pending', 'driver')))
    await login.onAuthenticated()
    expect(href()).toBe('/wrong-app')
    expect(mocks.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
    expect(cached()).toMatchObject({ profile: null, profileKnown: true })
  })

  it.each([
    ['does not load', () => mocks.getBootstrap.mockRejectedValue(new TypeError('fetch failed'))],
    ['is not known yet', () => mocks.getBootstrap.mockResolvedValue(answer(null, true))],
  ])('stays and says so when the account %s, until it does', async (_, prepare) => {
    await atPassword()
    prepare()
    await expect(login.onAuthenticated()).rejects.toMatchObject({ code: 'network' })
    expect(step()).toBe('password')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onAuthenticated()
    expect(href()).toBe('/account')
  })

  it('does not believe that there is no account', async () => {
    await atPassword()
    await expect(login.onAuthenticated()).rejects.toMatchObject({ code: 'not_authenticated' })
  })

  it('only updates the page if the visitor has left the form meanwhile', async () => {
    await atPassword()
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await router.navigate({ to: '/' })
    await login.onAuthenticated()
    expect(href()).toBe('/')
    expect(cached()).toMatchObject({ profile: { id: 'user-1' } })
  })
})

describe('after a code', () => {
  async function atCode(kind: 'code' | 'forgot') {
    await open('/', '/login?redirect=%2Faccount')
    await change('phone')
    useLoginStore.setState({ phone: PHONE, codesSentAt: { [PHONE]: Date.now() } })
    if (kind === 'forgot') await change('password')
    await change(kind)
  }

  it('asks a new customer for the name, and the browser can still go back', async () => {
    await atCode('code')
    mocks.getBootstrap.mockResolvedValue(answer(account('incomplete')))
    await login.onVerified('profile')
    expect(step()).toBe('profile')
    await back()
    expect(href()).toBe('/')
  })

  it('finishes when the account turns out to be registered', async () => {
    await atCode('code')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onVerified('profile')
    expect(href()).toBe('/account')
  })

  it('takes a saved account from there to the page it started from', async () => {
    await atCode('code')
    mocks.getBootstrap.mockResolvedValue(answer(account('incomplete')))
    await login.onVerified('profile')

    // Registered, but only the settings answered: the profile in the cache is the old one.
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await expect(login.onAuthenticated()).rejects.toMatchObject({ code: 'network' })
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onAuthenticated()
    expect(href()).toBe('/account')
  })

  it('asks for a new password, then leaves', async () => {
    await atCode('forgot')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onVerified('new-password')
    expect(step()).toBe('new-password')
    await login.onAuthenticated()
    expect(href()).toBe('/account')
    expect(useLoginStore.getState().choosingPassword).toBe(false)
  })

  it('still asks for the new password when the account loads late', async () => {
    await atCode('forgot')
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await expect(login.onVerified('new-password')).rejects.toMatchObject({ code: 'network' })
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onVerified('new-password')
    expect(step()).toBe('new-password')
  })

  it('going back from the new password signs out and asks for the number', async () => {
    await atCode('forgot')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await login.onVerified('new-password')
    await login.actions.signOut()
    await change('phone')
    expect(step()).toBe('phone')
    expect(cached()).toMatchObject({ profile: null })
  })
})

describe('other tabs', () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20))

  it('shows the other user when another tab signs in', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await open('/account')
    mocks.getBootstrap.mockResolvedValue(answer(account('active', 'customer', 'user-2')))
    emit('SIGNED_IN', { user: { id: 'user-2' } })
    await vi.waitFor(() => expect(cached()).toMatchObject({ profile: { id: 'user-2' } }))
  })

  it('leaves the sign-in form when another tab signs in', async () => {
    await open('/login?step=phone&redirect=%2Faccount')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await vi.waitFor(() => expect(href()).toBe('/account'))
  })

  it('ignores a tab that is only seen again', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await open('/account')
    mocks.getBootstrap.mockClear()
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    emit('TOKEN_REFRESHED', { user: { id: 'user-1' } })
    emit('INITIAL_SESSION', { user: { id: 'user-1' } })
    await settled()
    expect(mocks.getBootstrap).not.toHaveBeenCalled()
  })

  it.each([
    ['SIGNED_IN', 'user-2'],
    ['SIGNED_OUT', null],
  ])('follows another tab also when its %s is the first thing this one hears', async (event, id) => {
    mocks.getBootstrap.mockResolvedValue(answer(account('active'), true))
    await open('/login?step=new-password')
    useLoginStore.setState({ phone: PHONE, choosingPassword: true })
    mocks.getBootstrap.mockResolvedValue(answer(id ? account('active', 'customer', id) : null))
    emit(event, id ? { user: { id } } : null)
    await vi.waitFor(() => expect(cached()?.profile?.id ?? null).toBe(id))
    await settled()
    await settle()
    expect(step()).not.toBe('new-password')
    expect(useLoginStore.getState()).toMatchObject({ phone: null, choosingPassword: false })
  })

  it('ignores what this tab did, and asks once for it', async () => {
    await open('/login?step=phone&redirect=%2Faccount')
    useLoginStore.setState({ phone: PHONE })
    await change('password')
    mocks.getBootstrap.mockClear()
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    mocks.auth.signInWithPassword.mockImplementation(async () => {
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      return { error: null }
    })
    await login.actions.signIn({ phone: PHONE, password: 'secret123' })
    // The tab may also be seen again while the account loads.
    const done = login.onAuthenticated()
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await done
    await settled()
    expect(mocks.getBootstrap).toHaveBeenCalledOnce()
    expect(href()).toBe('/account')
  })

  it('keeps a code that was right until the account loads, and asks for the new password', async () => {
    await open('/', '/login?redirect=%2Faccount')
    await change('phone')
    useLoginStore.setState({ phone: PHONE })
    await change('password')
    await change('forgot')
    mocks.auth.verifyOtp.mockImplementation(async () => {
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      return { error: null }
    })
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await login.actions.verifyCode({ phone: PHONE, code: '123456', sentAt: Date.now() })
    await expect(login.onVerified('new-password')).rejects.toMatchObject({ code: 'network' })

    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await vi.waitFor(() => expect(step()).toBe('new-password'))
    expect(useLoginStore.getState()).toMatchObject({ phone: PHONE, choosingPassword: true })
  })

  /** A code for a new password was right, but the account does not load, also not when the tab is seen again. */
  async function stuckAfterCode() {
    await open('/', '/login?redirect=%2Faccount')
    await change('phone')
    useLoginStore.setState({ phone: PHONE })
    await change('password')
    await change('forgot')
    mocks.auth.verifyOtp.mockImplementation(async () => {
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      return { error: null }
    })
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await login.actions.verifyCode({ phone: PHONE, code: '123456', sentAt: Date.now() })
    await expect(login.onVerified('new-password')).rejects.toMatchObject({ code: 'network' })
    const asked = mocks.getBootstrap.mock.calls.length
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await vi.waitFor(() => expect(mocks.getBootstrap.mock.calls.length).toBeGreaterThan(asked))
    await settled()
    await settle()
  }

  it('still asks for the new password after the account failed to load twice', async () => {
    await stuckAfterCode()
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await vi.waitFor(() => expect(step()).toBe('new-password'))
    expect(useLoginStore.getState()).toMatchObject({ phone: PHONE, choosingPassword: true })
  })

  it.each([
    ['', false],
    [', after the first one signed out', true],
  ])('never asks another user for a new password%s', async (_, signedOutFirst) => {
    await stuckAfterCode()
    if (signedOutFirst) emit('SIGNED_OUT', null)
    mocks.getBootstrap.mockResolvedValue(answer(account('active', 'customer', 'user-2')))
    emit('SIGNED_IN', { user: { id: 'user-2' } })
    await vi.waitFor(() => expect(cached()).toMatchObject({ profile: { id: 'user-2' } }))
    await settled()
    await settle()
    expect(step()).not.toBe('new-password')
    expect(useLoginStore.getState()).toMatchObject({ phone: null, choosingPassword: false })
    if (!signedOutFirst) expect(href()).toBe('/account')
  })

  it('forgets the form when somebody else signs in instead', async () => {
    await open('/login?step=phone&redirect=%2Faccount')
    useLoginStore.setState({ phone: PHONE, choosingPassword: true })
    mocks.getBootstrap.mockResolvedValue(answer(account('active', 'customer', 'user-2')))
    emit('SIGNED_IN', { user: { id: 'user-2' } })
    await vi.waitFor(() => expect(href()).toBe('/account'))
    expect(useLoginStore.getState()).toMatchObject({ phone: null, choosingPassword: false })
  })

  it('forgets the form for another user also when the settings did not load', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('active'), true))
    await open('/login?step=new-password')
    useLoginStore.setState({ phone: PHONE, choosingPassword: true })
    mocks.getBootstrap.mockResolvedValue(answer(account('active', 'customer', 'user-2')))
    emit('SIGNED_IN', { user: { id: 'user-2' } })
    await vi.waitFor(() => expect(cached()).toMatchObject({ profile: { id: 'user-2' } }))
    await settled()
    expect(useLoginStore.getState().choosingPassword).toBe(false)
  })

  it('leaves the name step when another tab has finished the same account', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('incomplete')))
    await open('/login?step=profile&redirect=%2Faccount')
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await vi.waitFor(() => expect(href()).toBe('/account'))
  })

  it('leaves the name step alone while the account is unfinished', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('incomplete')))
    await open('/login?step=profile&redirect=%2Faccount')
    const invalidate = vi.spyOn(router, 'invalidate')
    emit('SIGNED_IN', { user: { id: 'user-1' } })
    await settled()
    expect(invalidate).not.toHaveBeenCalled()
    expect(step()).toBe('profile')
  })

  it('asks about an unfinished account on the name step only, once in 30 seconds', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('incomplete')))
    await open('/login?step=profile&redirect=%2Faccount')
    const now = vi.spyOn(Date, 'now')
    const seenAgain = async (seconds: number) => {
      now.mockReturnValue(1_800_000_000_000 + seconds * 1000)
      mocks.getBootstrap.mockClear()
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      await settled()
      return mocks.getBootstrap.mock.calls.length
    }
    expect(await seenAgain(0)).toBe(1)
    expect(await seenAgain(1)).toBe(0)
    expect(await seenAgain(29)).toBe(0)
    expect(await seenAgain(31)).toBe(1)
    await router.navigate({ to: '/' })
    expect(await seenAgain(90)).toBe(0)
    now.mockRestore()
  })

  describe('a tab that is seen again', () => {
    const START = 1_800_000_000_000
    let now: ReturnType<typeof vi.spyOn>
    beforeEach(() => (now = vi.spyOn(Date, 'now').mockReturnValue(START)))
    afterEach(() => {
      now.mockRestore()
      vi.restoreAllMocks()
    })
    async function seenAgain(seconds: number, event = 'SIGNED_IN') {
      now.mockReturnValue(START + seconds * 1000)
      mocks.getBootstrap.mockClear()
      emit(event, { user: { id: 'user-1' } })
      await settled()
      return mocks.getBootstrap.mock.calls.length
    }

    it('asks for the profile at most once a minute, and leaves the page alone if nothing changed', async () => {
      mocks.getBootstrap.mockImplementation(async () => answer(account('active')))
      await open('/account')
      const invalidate = vi.spyOn(router, 'invalidate')
      expect(await seenAgain(59)).toBe(0)
      expect(await seenAgain(61)).toBe(1)
      expect(await seenAgain(120)).toBe(0)
      // After a long time Supabase announces a new token instead.
      expect(await seenAgain(4000, 'TOKEN_REFRESHED')).toBe(1)
      expect(invalidate).not.toHaveBeenCalled()
    })

    it('does not ask while it is hidden, or for a guest', async () => {
      mocks.getBootstrap.mockResolvedValue(answer(account('active')))
      await open('/account')
      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      expect(await seenAgain(61)).toBe(0)
      visibility.mockReturnValue('visible')
      expect(await seenAgain(62)).toBe(1)
      mocks.getBootstrap.mockResolvedValue(answer(null))
      emit('SIGNED_OUT', null)
      await settled()
      mocks.getBootstrap.mockClear()
      now.mockReturnValue(START + 900_000)
      emit('INITIAL_SESSION', null)
      await settled()
      expect(mocks.getBootstrap).not.toHaveBeenCalled()
    })

    it('leaves the page alone when it cannot ask', async () => {
      mocks.getBootstrap.mockResolvedValue(answer(account('active')))
      await open('/account')
      const invalidate = vi.spyOn(router, 'invalidate')
      mocks.getBootstrap.mockResolvedValue(answer(null, true))
      expect(await seenAgain(61)).toBe(1)
      expect(invalidate).not.toHaveBeenCalled()
      expect(cached()).toMatchObject({ profile: { id: 'user-1' } })
    })
  })

  it('never asks twice at once', async () => {
    await open('/')
    let running = 0
    let most = 0
    mocks.getBootstrap.mockImplementation(async () => {
      most = Math.max(most, ++running)
      await new Promise((resolve) => setTimeout(resolve, 5))
      running -= 1
      return answer(account('active', 'customer', 'user-2'))
    })
    emit('SIGNED_IN', { user: { id: 'user-2' } })
    await Promise.all([login.onAuthenticated(), login.onAuthenticated()])
    expect(most).toBe(1)
  })
})
