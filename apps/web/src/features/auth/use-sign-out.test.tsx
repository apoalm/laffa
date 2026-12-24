// @vitest-environment jsdom
import { onlineManager, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Bootstrap } from '../../lib/bootstrap'
import { createQueryClient } from '../../lib/query-client'
import { useSignOut } from './use-sign-out'

const mocks = vi.hoisted(() => ({
  signOut: vi.fn<() => Promise<void>>(),
  getBootstrap: vi.fn<() => Promise<unknown>>(),
  router: { invalidate: vi.fn(), navigate: vi.fn() },
}))
vi.mock('@laffa/api', () => ({ createAuthActions: () => ({ signOut: mocks.signOut }) }))
vi.mock('../../lib/supabase.browser', () => ({ getBrowserClient: () => ({}) }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@tanstack/react-router', () => ({ useRouter: () => mocks.router }))

const signedIn = { locale: 'en', supportPhone: null, profile: { id: 'user-1' }, incomplete: false } as Bootstrap
const guest: Bootstrap = { locale: 'ar', supportPhone: null, profile: null, incomplete: false }

async function signOut(options?: Parameters<typeof useSignOut>[0]) {
  const queryClient = createQueryClient()
  queryClient.setQueryData(['bootstrap'], signedIn)
  const { result } = renderHook(() => useSignOut(options), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  await act(() => result.current.mutateAsync())
  return queryClient.getQueryData<Bootstrap>(['bootstrap'])
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.signOut.mockResolvedValue()
  mocks.getBootstrap.mockResolvedValue(guest)
})

describe('useSignOut', () => {
  it('loads the page data again, then shows the page as a guest', async () => {
    await expect(signOut()).resolves.toEqual(guest)
    expect(mocks.router.invalidate).toHaveBeenCalledOnce()
    expect(mocks.router.navigate).not.toHaveBeenCalled()
  })

  it('does the same when signing out rejects, because the device is signed out anyway', async () => {
    mocks.signOut.mockRejectedValue(new Error('network'))
    await expect(signOut()).resolves.toEqual(guest)
    expect(mocks.router.invalidate).toHaveBeenCalledOnce()
  })

  it('drops the profile when the page data cannot be loaded, even without a connection', async () => {
    onlineManager.setOnline(false)
    mocks.getBootstrap.mockRejectedValue(new Error('network'))
    await expect(signOut()).resolves.toEqual({ ...signedIn, profile: null, incomplete: true })
    onlineManager.setOnline(true)
  })

  it('can leave for the home page', async () => {
    await signOut({ goHome: true })
    expect(mocks.router.navigate).toHaveBeenCalledExactlyOnceWith({ to: '/' })
  })
})
