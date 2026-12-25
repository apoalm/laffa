// @vitest-environment jsdom
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Bootstrap } from '../lib/bootstrap'
import { bootstrapQuery, changeCachedLocale, recoverBootstrap } from '../lib/bootstrap-client'
import { createQueryClient } from '../lib/query-client'
import { useSignOut } from './use-sign-out'

const mocks = vi.hoisted(() => {
  const getBootstrap = vi.fn<(options: { signal: AbortSignal }) => Promise<Bootstrap>>()
  const site = { home: '/start', supabase: () => {}, getBootstrap }
  return {
    signOut: vi.fn<() => Promise<void>>(),
    getBootstrap,
    router: { invalidate: vi.fn(), navigate: vi.fn(), options: { context: { site } } },
  }
})
vi.mock('@laffa/api', () => ({ createAuthActions: () => ({ signOut: mocks.signOut }) }))
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => ({}) }))
vi.mock('@tanstack/react-router', () => ({ useRouter: () => mocks.router }))

const signedIn = {
  locale: 'ar',
  supportPhone: '19000',
  profile: { id: 'user-1' },
  settingsKnown: true,
  profileKnown: true,
} as Bootstrap
const signedOut: Bootstrap = { ...signedIn, profile: null }

let queryClient: QueryClient
const cached = () => queryClient.getQueryData(bootstrapQuery.queryKey)

function signOut(options?: Parameters<typeof useSignOut>[0]) {
  const { result } = renderHook(() => useSignOut(options), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  return act(() => result.current.mutateAsync())
}

/** Lets a mocked call answer only when told to. */
function hold<T>(mock: { mockReturnValueOnce(value: Promise<T>): unknown }) {
  let answer!: (value: T) => void
  mock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  return answer
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.signOut.mockResolvedValue()
  // Whatever still asks gets the answer from before the sign-out.
  mocks.getBootstrap.mockResolvedValue(signedIn)
  queryClient = createQueryClient(mocks)
  queryClient.setQueryData(bootstrapQuery.queryKey, signedIn)
})

describe('useSignOut', () => {
  it('shows the page as a guest sees it, without asking the server', async () => {
    await signOut()
    expect(cached()).toEqual(signedOut)
    expect(mocks.getBootstrap).not.toHaveBeenCalled()
    expect(mocks.router.invalidate).toHaveBeenCalledOnce()
    expect(mocks.router.navigate).not.toHaveBeenCalled()
  })

  it('does the same when signing out rejects, because the device is signed out anyway', async () => {
    mocks.signOut.mockRejectedValue(new Error('network'))
    await signOut()
    expect(cached()).toEqual(signedOut)
    expect(mocks.router.invalidate).toHaveBeenCalledOnce()
  })

  it('can leave for the home page', async () => {
    await signOut({ goHome: true })
    expect(mocks.router.navigate).toHaveBeenCalledExactlyOnceWith({ to: '/start', ignoreBlocker: true })
  })

  it.each(['before', 'after'])('stays signed out if the language changes just %s it settles', async (moment) => {
    const settle = hold(mocks.signOut)
    const answer = hold(mocks.getBootstrap)
    const done = signOut()
    if (moment === 'after') settle()
    // Give the sign-out time to start whatever it does next.
    await new Promise((resolve) => setTimeout(resolve, 10))
    changeCachedLocale(queryClient, 'en')
    settle()
    await new Promise((resolve) => setTimeout(resolve, 10))
    answer(signedIn)
    await done
    expect(cached()).toEqual({ ...signedOut, locale: 'en' })
  })

  it('stops a running recovery, so its older answer cannot bring the profile back', async () => {
    queryClient.setQueryData(bootstrapQuery.queryKey, { ...signedIn, profileKnown: false })
    const answer = hold(mocks.getBootstrap)
    const recovery = recoverBootstrap(queryClient)
    await vi.waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledOnce())
    await signOut()
    // Aborted for real: the server can no longer set the session cookie again.
    expect(mocks.getBootstrap.mock.lastCall?.[0].signal.aborted).toBe(true)
    answer(signedIn)
    await expect(recovery).resolves.toBe(false)
    expect(cached()).toEqual(signedOut)
  })
})
