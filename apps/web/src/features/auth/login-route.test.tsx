// @vitest-environment jsdom
import type { AccountStatus, AppRole, SessionProfile } from '@laffa/shared'
import { resetLogin } from '@laffa/web-core/auth/login-store'
import { refreshSession } from '@laffa/web-core/auth/session'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getRouter } from '../../router'

const mocks = vi.hoisted(() => ({
  getBootstrap: vi.fn<(options: { signal: AbortSignal }) => Promise<unknown>>(),
  auth: {
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
    signInWithPassword: vi.fn(),
    getSession: vi.fn(),
    updateUser: vi.fn(),
  },
  rpc: vi.fn(),
}))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => ({ auth: mocks.auth, rpc: mocks.rpc }) }))

const PHONE = '+201012345678'
const account = (status: AccountStatus, role: AppRole = 'customer', id = 'user-1'): SessionProfile => ({
  id,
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
  settingsKnown: !incomplete,
  profileKnown: !incomplete || profile !== null,
})

/** Answers of the server that the test never gives. They end with the test, or the next one would wait. */
let unanswered: ((value: unknown) => void)[] = []
const never = () => new Promise((resolve) => unanswered.push(resolve))

async function open(href: string) {
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  // The root route renders the whole document.
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return router
}
const title = (name: string) => screen.findByRole('heading', { level: 1, name })
const username = () => document.querySelector<HTMLInputElement>('input[autocomplete="username"]')?.value

/** What Supabase announces on every page load with a stored session, in its order. See session.test.ts. */
function pageLoad(emit: (event: string, session: object) => void, id: string) {
  emit('SIGNED_IN', { user: { id } })
  emit('INITIAL_SESSION', { user: { id } })
}

beforeAll(() => {
  window.scrollTo = () => {}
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
})
afterEach(async () => {
  cleanup()
  for (const end of unanswered) end(answer(null))
  unanswered = []
  await new Promise((resolve) => setTimeout(resolve, 0))
})

it('leaves the customer site open to search engines', async () => {
  mocks.getBootstrap.mockResolvedValue(answer(null))
  await open('/')
  await screen.findByRole('heading', { level: 1 })
  expect(document.querySelector('meta[name="theme-color"]')).toBeTruthy()
  expect(document.querySelector('meta[name="robots"]')).toBeNull()
})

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
    // Somebody new chooses a town first.
    await waitFor(() => expect(router.state.location.href).toBe('/town'))
  })

  it.each(['/Login', '/login/'])('works the same at %s', async (path) => {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    await open(path)
    await title('Welcome to Laffa')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await title('Your mobile number')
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

  describe('a page that was dropped while its code was awaited', () => {
    const keep = (age: number, step = 'code') =>
      sessionStorage.setItem('laffa-code', JSON.stringify({ phone: PHONE, step, sentAt: Date.now() - age }))
    afterEach(() => sessionStorage.clear())

    it.each([
      ['code', 'Enter the code'],
      ['forgot', 'Forgot password'],
    ])('comes back to %s', async (step, heading) => {
      mocks.getBootstrap.mockResolvedValue(answer(null))
      keep(60_000, step)
      const router = await open(`/login?step=${step}&redirect=%2Faccount`)
      await title(heading)
      expect(router.state.location.search).toEqual({ step, redirect: '/account' })
      expect(router.state.location.href).not.toContain('1012345678')
      expect(sessionStorage.getItem('laffa-code')).toContain(PHONE)
      await userEvent.click(screen.getByRole('button', { name: 'Back' }))
      await waitFor(() => expect(sessionStorage.getItem('laffa-code')).toBeNull())
    })

    it.each([
      ['the code has expired', () => keep(300_000)],
      ['the storage holds something else', () => sessionStorage.setItem('laffa-code', '{oops')],
    ])('starts from the number when %s', async (_, prepare) => {
      mocks.getBootstrap.mockResolvedValue(answer(null))
      prepare()
      await open('/login?step=code')
      await title('Your mobile number')
      expect(sessionStorage.getItem('laffa-code')).toBeNull()
    })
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

describe('a reload whose profile does not load at first', () => {
  it.each([
    ['new-password', 'active', 'New password', 1],
    ['new-password', 'active', 'New password', 2],
    ['profile', 'incomplete', 'One last step', 1],
    ['profile', 'incomplete', 'One last step', 2],
  ] as const)('stays on %s (%s, "%s") after failed answers: %i', async (step, status, heading, failed) => {
    for (let i = 0; i < failed; i++) mocks.getBootstrap.mockResolvedValueOnce(answer(null, true))
    // The page asks again by itself. After one failure, Supabase speaks before that answer arrives.
    if (failed === 1) mocks.getBootstrap.mockImplementationOnce(never)
    mocks.getBootstrap.mockResolvedValue(answer(account(status)))
    const router = await open(`/login?step=${step}&redirect=%2Faccount`)
    await title('Something went wrong')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    await waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledTimes(2))
    await act(async () => pageLoad(mocks.auth.onAuthStateChange.mock.lastCall?.[0], 'user-1'))
    await title(heading)
    expect(router.state.location.href).toBe(`/login?step=${step}&redirect=%2Faccount`)
    expect(username()).toBe(PHONE)
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(mocks.getBootstrap).toHaveBeenCalledTimes(3)
  })
})

it('frees the button when the account never loads after a correct password, and the next press works', async () => {
  mocks.getBootstrap.mockResolvedValue(answer(null))
  mocks.rpc.mockResolvedValue({ data: null, error: null, status: 200 })
  mocks.auth.signInWithPassword.mockResolvedValue({ error: null })
  const router = await open('/login?step=phone&redirect=%2Faccount')
  await userEvent.type(await screen.findByLabelText('Mobile number'), '1012345678{Enter}')
  await title('Welcome back')
  await userEvent.type(screen.getByLabelText('Password'), 'secret123')
  const button = screen.getByRole('button', { name: 'Sign in' })
  const isBusy = () => button.getAttribute('aria-disabled') === 'true'

  // Like a real request, it fails only when it is stopped.
  mocks.getBootstrap.mockImplementation(
    ({ signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))),
  )
  vi.useFakeTimers()
  try {
    fireEvent.submit(document.querySelector('form')!)
    await act(() => vi.advanceTimersByTimeAsync(11_000))
    expect(isBusy()).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(2_000))
    expect(isBusy()).toBe(false)
  } finally {
    vi.useRealTimers()
  }
  expect(screen.getByRole('alert').textContent).toBe('We couldn’t connect. Check your connection and try again.')

  mocks.getBootstrap.mockResolvedValue(answer(account('active')))
  await userEvent.click(button)
  await waitFor(() => expect(router.state.location.href).toBe('/account'))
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
    await title('Something went wrong')
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(mocks.auth.signOut).not.toHaveBeenCalled()
  })
})

it('keeps what was typed when the tab is seen again and nothing changed', async () => {
  mocks.getBootstrap.mockImplementation(async () => answer(account('active')))
  await open('/login?step=new-password')
  await title('New password')
  await userEvent.type(screen.getByLabelText('New password'), 'half-typ')
  await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
  await act(async () => mocks.auth.onAuthStateChange.mock.lastCall?.[0]('SIGNED_IN', { user: { id: 'user-1' } }))
  await waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledTimes(2))
  now.mockRestore()
  expect(screen.getByLabelText<HTMLInputElement>('New password').value).toBe('half-typ')
})

describe('another user takes over the browser', () => {
  const HEADING = { 'new-password': 'New password', profile: 'One last step' } as const
  const other = (status: AccountStatus = 'active') => account(status, 'customer', 'user-2')

  /** The first user has filled in the form of this step. */
  async function fill(step: keyof typeof HEADING) {
    mocks.getBootstrap.mockResolvedValue(answer(account(step === 'profile' ? 'incomplete' : 'active')))
    mocks.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null })
    mocks.auth.updateUser.mockResolvedValue({ error: null })
    mocks.rpc.mockResolvedValue({ data: null, error: null, status: 200 })
    const router = await open(`/login?step=${step}&redirect=%2Faccount`)
    await title(HEADING[step])
    if (step === 'profile') await userEvent.type(screen.getByLabelText('Your name'), 'Sara')
    await userEvent.type(screen.getByLabelText(step === 'profile' ? 'Password' : 'New password'), 'secret123')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    const emit = mocks.auth.onAuthStateChange.mock.lastCall?.[0]
    function takeOver() {
      mocks.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } }, error: null })
      emit('SIGNED_IN', { user: { id: 'user-2' } })
    }
    return { router, takeOver }
  }
  function expectNothingSent() {
    expect(mocks.auth.updateUser).not.toHaveBeenCalled()
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect(mocks.auth.signOut).not.toHaveBeenCalled()
  }

  describe.each(['new-password', 'profile'] as const)('on %s', (step) => {
    it('leaves for their account when it loads', async () => {
      const { router, takeOver } = await fill(step)
      mocks.getBootstrap.mockResolvedValue(answer(other()))
      await act(async () => takeOver())
      await waitFor(() => expect(router.state.location.href).toBe('/account'))
      await title('Account')
      expectNothingSent()
    })

    it('leaves the step at once when their account is slow', async () => {
      const { router, takeOver } = await fill(step)
      let load!: (value: unknown) => void
      mocks.getBootstrap.mockReturnValue(new Promise((resolve) => (load = resolve)))
      await act(async () => takeOver())
      await screen.findByRole('status', { name: 'Loading' })
      expect(screen.queryByRole('heading')).toBeNull()
      expect(router.state.location.href).toBe('/login?redirect=%2Faccount')
      await act(async () => load(answer(other())))
      await waitFor(() => expect(router.state.location.href).toBe('/account'))
      expectNothingSent()
    })

    it('does so also when the page data of the first user is still loading', async () => {
      const { router, takeOver } = await fill(step)
      mocks.getBootstrap.mockImplementation(never)
      void refreshSession(router.options.context.queryClient)
      await waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledTimes(2))
      await act(async () => takeOver())
      await screen.findByRole('status', { name: 'Loading' })
      expect(router.state.location.href).toBe('/login?redirect=%2Faccount')
    })

    it('says so when their account does not load, and leaves once it does', async () => {
      const { router, takeOver } = await fill(step)
      mocks.getBootstrap.mockResolvedValue(answer(null, true))
      await act(async () => takeOver())
      await title('Something went wrong')
      expect(router.state.location.href).toBe('/login?redirect=%2Faccount')
      mocks.getBootstrap.mockResolvedValue(answer(other()))
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await waitFor(() => expect(router.state.location.href).toBe('/account'))
      expectNothingSent()
    })

    it('sends nothing for a save pressed right after', async () => {
      const { takeOver } = await fill(step)
      mocks.getBootstrap.mockImplementation(never)
      const form = document.querySelector('form')!
      await act(async () => {
        takeOver()
        fireEvent.submit(form)
      })
      await screen.findByRole('status', { name: 'Loading' })
      expectNothingSent()
    })

    it('sends nothing for a save pressed before this tab has heard of it', async () => {
      await fill(step)
      mocks.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } }, error: null })
      await userEvent.click(screen.getByRole('button', { name: /Save and sign in|Create account/ }))
      expect((await screen.findByRole('alert')).textContent).toBe(
        'Your session has ended. Go back and enter your number again.',
      )
      expectNothingSent()
    })
  })

  it('gives them a form of their own if they have not finished', async () => {
    const { router, takeOver } = await fill('profile')
    mocks.getBootstrap.mockResolvedValue(answer(other('incomplete')))
    await act(async () => takeOver())
    await waitFor(() => expect(router.state.matches[0]?.context.bootstrap.profile?.id).toBe('user-2'))
    await title('One last step')
    expect(screen.getByLabelText<HTMLInputElement>('Your name').value).toBe('')
    expect(router.state.location.href).toContain('step=profile')
    await userEvent.type(screen.getByLabelText('Your name'), 'Omar')
    await userEvent.type(screen.getByLabelText('Password'), 'secret456')
    mocks.getBootstrap.mockResolvedValue(answer(other()))
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(router.state.location.href).toBe('/account'))
    expect(mocks.auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: 'secret456' })
  })

  it('knows the first user from the stored session, when the page never loaded them', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    const router = await open('/login?step=new-password&redirect=%2Faccount')
    await title('Something went wrong')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    const emit = mocks.auth.onAuthStateChange.mock.lastCall?.[0]
    await act(async () => pageLoad(emit, 'user-1'))
    expect(router.state.location.href).toContain('step=new-password')
    mocks.getBootstrap.mockResolvedValue(answer(other()))
    await act(async () => emit('SIGNED_IN', { user: { id: 'user-2' } }))
    await waitFor(() => expect(router.state.location.href).toBe('/account'))
  })
})

describe('/account', () => {
  const GUEST = 'You’re browsing as a guest'

  it('does not take a customer for a guest when the account did not load', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null, true))
    const router = await open('/account')
    await title('Something went wrong')
    expect(screen.queryByText(GUEST)).toBeNull()
    expect(router.state.location.href).toBe('/account')
    // The page asks again by itself once.
    await waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledTimes(2))
    mocks.getBootstrap.mockResolvedValue(answer(account('active')))
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await title('Account')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
  })

  it('is the page of a guest if only the settings failed', async () => {
    mocks.getBootstrap.mockResolvedValue({ ...answer(null), settingsKnown: false })
    await open('/account')
    await title('Account')
    expect(screen.getByText(GUEST)).toBeTruthy()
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
