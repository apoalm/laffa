// @vitest-environment jsdom
import type { AccountStatus, SessionProfile } from '@laffa/shared'
import { createLogin } from '@laffa/web-core/auth/login'
import { resetLogin, useLoginStore } from '@laffa/web-core/auth/login-store'
import { followSession } from '@laffa/web-core/auth/session'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { bootstrapQuery } from '@laffa/web-core/lib/bootstrap-client'
import { createMemoryHistory } from '@tanstack/react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getRouter } from '../../router'
import { site } from '../../site'

type Listener = (event: string, session: { user: { id: string } } | null) => void
const mocks = vi.hoisted(() => ({
  getBootstrap: vi.fn<() => Promise<unknown>>(),
  auth: {
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
}))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => ({ auth: mocks.auth }) }))

const PHONE = '+201012345678'
const account = (status: AccountStatus): SessionProfile => ({
  id: 'user-1',
  role: 'customer',
  status,
  fullName: 'سارة',
  phone: PHONE,
  locale: 'ar',
  inviteCode: 'SARA2345',
})
const answer = (profile: SessionProfile | null): Bootstrap => ({
  locale: 'ar',
  supportPhone: null,
  profile,
  settingsKnown: true,
  profileKnown: true,
})

let router: ReturnType<typeof getRouter>
let login: ReturnType<typeof createLogin>
let emit: Listener
let stopFollowing: () => void
const cached = () => router.options.context.queryClient.getQueryData(bootstrapQuery.queryKey)
const href = () => router.state.location.href

async function open(href: string) {
  router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  router.history.subscribe(() => router.load())
  const { queryClient } = router.options.context
  login = createLogin(router, queryClient, site)
  stopFollowing = followSession(router, queryClient, site)
  emit = mocks.auth.onAuthStateChange.mock.lastCall?.[0] as Listener
  await router.load()
}

beforeAll(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
  vi.stubEnv('VITE_PARTNERS_URL', 'https://partners.laffa.test')
  vi.stubEnv('VITE_MEDIA_HOST', 'media.laffa.test')
})
beforeEach(() => {
  vi.resetAllMocks()
  resetLogin()
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  mocks.getBootstrap.mockResolvedValue(answer(null))
})
afterEach(() => stopFollowing())

// The sign-in itself is tested in packages/web-core. These need the pages of this site and their rules.

describe('after a sign-in', () => {
  it('shows a suspended customer why', async () => {
    useLoginStore.setState({ phone: PHONE })
    await open('/login?step=password&redirect=%2Faccount')
    expect(href()).toContain('step=password')
    mocks.getBootstrap.mockResolvedValue(answer(account('suspended')))
    await login.onAuthenticated()
    expect(href()).toBe('/suspended')
  })
})

describe('other tabs', () => {
  it('shows a guest when another tab signs out', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('suspended')))
    await open('/suspended')
    mocks.getBootstrap.mockClear()
    emit('SIGNED_OUT', null)
    await vi.waitFor(() => expect(href()).toBe('/account'))
    expect(cached()).toMatchObject({ profile: null })
    expect(mocks.getBootstrap).not.toHaveBeenCalled()
  })

  describe('a tab that is seen again', () => {
    it('moves a customer who was suspended meanwhile', async () => {
      const start = 1_800_000_000_000
      const now = vi.spyOn(Date, 'now').mockReturnValue(start)
      mocks.getBootstrap.mockResolvedValue(answer(account('active')))
      await open('/account')
      mocks.getBootstrap.mockResolvedValue(answer(account('suspended')))
      now.mockReturnValue(start + 61_000)
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      await vi.waitFor(() => expect(href()).toBe('/suspended'))
      now.mockRestore()
    })
  })
})
