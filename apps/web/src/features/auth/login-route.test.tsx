// @vitest-environment jsdom
import type { AccountStatus, AppRole, SessionProfile } from '@laffa/shared'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetLogin } from './login-store'
import type { Bootstrap } from '../../lib/bootstrap'
import { getRouter } from '../../router'

const mocks = vi.hoisted(() => ({
  getBootstrap: vi.fn<() => Promise<unknown>>(),
  auth: { signOut: vi.fn(), onAuthStateChange: vi.fn(), signInWithPassword: vi.fn() },
  rpc: vi.fn(),
}))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('../../lib/supabase.browser', () => ({ getBrowserClient: () => ({ auth: mocks.auth, rpc: mocks.rpc }) }))

const PHONE = '+201012345678'
const account = (status: AccountStatus, role: AppRole = 'customer'): SessionProfile => ({
  id: 'user-1',
  role,
  status,
  fullName: null,
  phone: PHONE,
  locale: 'en',
  inviteCode: 'SARA2345',
})
const answer = (profile: SessionProfile | null, incomplete = false): Bootstrap => ({
  locale: 'en',
  supportPhone: null,
  profile,
  incomplete,
})

async function open(href: string) {
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  // The root route renders the whole document.
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return router
}
const title = (name: string) => screen.findByRole('heading', { level: 1, name })
const username = () => document.querySelector<HTMLInputElement>('input[autocomplete="username"]')?.value

beforeAll(() => {
  window.scrollTo = () => {}
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
  vi.stubEnv('VITE_PARTNERS_URL', 'https://partners.laffa.test')
})
beforeEach(() => {
  vi.resetAllMocks()
  resetLogin()
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
})
afterEach(cleanup)

describe('/login', () => {
  it('shows the form, with a way in for guests', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    const router = await open('/login?redirect=%2Faccount')
    await title('Welcome to Laffa')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await title('Your mobile number')
    expect(router.state.location.href).toBe('/login?redirect=%2Faccount&step=phone')
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await title('Welcome to Laffa')
    await userEvent.click(screen.getByRole('button', { name: 'Browse as guest' }))
    await waitFor(() => expect(router.state.location.href).toBe('/'))
  })

  it.each([
    ['profile', 'incomplete', 'One last step'],
    ['new-password', 'active', 'New password'],
  ] as const)('knows whose password it is on %s after a reload', async (step, status, heading) => {
    mocks.getBootstrap.mockResolvedValue(answer(account(status)))
    await open(`/login?step=${step}`)
    await title(heading)
    expect(username()).toBe(PHONE)
  })

  it('says so when the profile did not load, and shows the step once it does', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await open('/login?step=new-password')
    await title('Something went wrong')
    expect(screen.getByText('We couldn’t connect. Check your connection and try again.')).toBeTruthy()
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await title('New password')
  })
})

describe('another user who signs in elsewhere', () => {
  it('keeps the session, although this form was in the middle of its own', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    mocks.rpc.mockResolvedValue({ data: null, error: null, status: 200 })
    await open('/login?step=phone')
    await userEvent.type(await screen.findByLabelText('Mobile number'), '1012345678{Enter}')
    await title('Welcome back')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    const emit = mocks.auth.onAuthStateChange.mock.lastCall?.[0]
    mocks.auth.signInWithPassword.mockImplementation(async () => {
      emit('SIGNED_IN', { user: { id: 'user-1' } })
      return { error: null }
    })
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    await userEvent.type(screen.getByLabelText('Password'), 'secret123{Enter}')
    await screen.findByRole('alert')

    await act(async () => emit('SIGNED_IN', { user: { id: 'user-2' } }))
    await title('Your mobile number')
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(mocks.auth.signOut).not.toHaveBeenCalled()
  })
})

describe('/wrong-app', () => {
  it.each(['/wrong-app', '/login'])('signs out a partner who comes from %s still signed in', async (href) => {
    mocks.getBootstrap.mockResolvedValue(answer(account('active', 'driver')))
    const router = await open(href)
    await title('This number belongs to a partner account')
    await waitFor(() => expect(mocks.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' }))
    await waitFor(() => expect(router.state.matches[0]?.context.bootstrap.profile).toBeNull())
    expect(router.state.location.pathname).toBe('/wrong-app')
  })

  it.each([
    ['a guest', null],
    ['a customer who has not finished', account('incomplete')],
    ['a suspended customer', account('suspended')],
  ])('does not sign out %s', async (_, profile) => {
    mocks.getBootstrap.mockResolvedValue(answer(profile))
    await open('/wrong-app')
    await title('This number belongs to a partner account')
    expect(mocks.auth.signOut).not.toHaveBeenCalled()
  })
})
