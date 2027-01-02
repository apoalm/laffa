// @vitest-environment jsdom
import type { AccountStatus, AppRole, SessionProfile } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { resetLogin } from '@laffa/web-core/auth/login-store'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getRouter } from './router'

const SENT = { submitted_at: '2026-12-24T10:00:00Z', reviewed_at: null, rejection_reason: null, center_id: 1, trade_ids: [] }
const REJECTED = { ...SENT, reviewed_at: '2026-12-24T11:00:00Z' }
const EMPTY = { data: [], error: null, status: 200 }
const STORE = {
  id: 's', name: 'منى سعيد', zone_id: 1, center_id: 1, center: null, section: null, hours: [], min_order_cents: 0, is_paused: false,
}
const DRIVING = {
  state: 'ready', open_orders: 0, max_open_orders: 2, fee_cents: 300, free_until: null, center: { id: 1, name_ar: 'القوصية', name_en: 'El Qusiya' },
}
const CRAFTING = {
  state: 'ready', has_now_room: true, center: DRIVING.center, trades: [], subscription: { status: 'trial', ends_at: '2100-02-25T22:00:00Z', renews: true, price_cents: null },
}
/** Answers the reads of a partner who waits, in a country without centers, and those of a merchant with an empty store. */
function answerReads(application: object[] = [SENT]) {
  // Whatever a request asks for, it finds nothing. Only the store of the merchant is there.
  const table: object = new Proxy({}, {
    get(_, name) {
      if (name === 'then') return (done: (value: unknown) => unknown) => Promise.resolve(EMPTY).then(done)
      return () => (name === 'single' ? Promise.resolve({ ...EMPTY, data: STORE }) : table)
    },
  })
  mocks.from.mockReturnValue(table)
  const answers: Record<string, unknown> = { my_partner_application: application, my_driving: DRIVING, my_crafting: CRAFTING }
  mocks.rpc.mockImplementation(async (name: string) => ({ ...EMPTY, data: answers[name] ?? EMPTY.data }))
}

const channel = { on: () => channel, subscribe: () => channel }
const mocks = vi.hoisted(() => ({
  getBootstrap: vi.fn<() => Promise<unknown>>(),
  auth: { signOut: vi.fn(), onAuthStateChange: vi.fn(), signInWithPassword: vi.fn() },
  rpc: vi.fn(),
  from: vi.fn(),
}))
vi.mock('./lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({
  getBrowserClient: () => ({ auth: mocks.auth, rpc: mocks.rpc, from: mocks.from, channel: () => channel, removeChannel: async () => 'ok' }),
}))

const NAME = 'منى سعيد'
const account = (role: AppRole, status: AccountStatus, id = 'user-1'): SessionProfile => ({
  id,
  role,
  status,
  fullName: NAME,
  phone: '+201012345678',
  locale: 'en',
  inviteCode: 'MONA2345',
})
const answer = (profile: SessionProfile | null, rest: Partial<Bootstrap> = {}): Bootstrap => ({
  locale: 'en',
  supportPhone: null,
  profile,
  settingsKnown: true,
  profileKnown: true,
  ...rest,
})
const unknown = answer(null, { settingsKnown: false, profileKnown: false })

async function open(href: string) {
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  // The root route renders the whole document.
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return { href: () => router.state.location.href }
}
const title = (name: string) => screen.findByRole('heading', { level: 1, name })
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const supportLink = () => screen.queryByRole('link', { name: 'Contact customer support' })

const AREAS = [
  ['merchant', 'Orders'],
  ['driver', 'Orders'],
  ['craftsman', 'Requests'],
  ['admin', 'Orders'],
] as const
/** Where the start page of a role ends up. */
const HOMES: Partial<Record<AppRole, string>> = { admin: '/admin/orders?tab=help', merchant: '/merchant/orders?tab=new', driver: '/driver/orders', craftsman: '/craftsman/requests' }
const homeOf = (role: AppRole) => HOMES[role] ?? `/${role}`

beforeAll(() => {
  window.scrollTo = () => {}
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
  vi.stubEnv('VITE_WEB_URL', 'https://laffa.test')
  vi.stubEnv('VITE_MEDIA_HOST', 'cdn.laffa.test')
})
beforeEach(() => {
  vi.resetAllMocks()
  resetLogin()
  answerReads()
  mocks.auth.signOut.mockResolvedValue({ error: null })
  mocks.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
})
afterEach(() => {
  cleanup()
  // They outlive the page.
  toast.dismiss()
})

describe('the areas', () => {
  it.each(AREAS)('opens the area of an active %s from the start page', async (role, heading) => {
    mocks.getBootstrap.mockResolvedValue(answer(account(role, 'active')))
    const { href } = await open('/')
    await title(heading)
    expect(href()).toBe(homeOf(role))
    expect(document.title).toBe(`${heading} | Laffa Partners`)
    expect(screen.getByText(NAME).tagName).toBe('BDI')
    // The language is in their account, and not at the top of every page.
    expect(screen.queryByRole('button', { name: 'العربية' })).toBeNull()
  })

  it.each(AREAS)('keeps an active %s out of the other areas', async (role, heading) => {
    mocks.getBootstrap.mockResolvedValue(answer(account(role, 'active')))
    for (const [other] of AREAS.filter(([name]) => name !== role)) {
      const { href } = await open(`/${other}`)
      await title(heading)
      expect(href()).toBe(homeOf(role))
      cleanup()
    }
  })

  it('asks a guest to sign in first', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    const { href } = await open('/merchant')
    await title('Welcome to Laffa')
    expect(href()).toBe('/login?redirect=%2Fmerchant')
  })

  it('says that a page inside an area does not exist', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('merchant', 'active')))
    await open('/merchant/nothing-here')
    await title('This page doesn’t exist')
  })

  it('goes to the sign-in page after signing out, with nothing to come back to', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('merchant', 'active')))
    const { href } = await open('/merchant')
    await title('Orders')
    await press('Sign out')
    await title('Welcome to Laffa')
    expect(href()).toBe('/login')
    expect(mocks.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
  })

  it('moves to the area of whoever signs in in another tab', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('merchant', 'active')))
    const { href } = await open('/merchant')
    await title('Orders')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'active', 'user-2')))
    await act(async () => mocks.auth.onAuthStateChange.mock.lastCall?.[0]('SIGNED_IN', { user: { id: 'user-2' } }))
    await title('Orders')
    expect(href()).toBe('/driver/orders')
  })
})

describe('the status pages', () => {
  it.each([
    ['pending', 'Your account is under review'],
    ['rejected', 'Your work details'],
    ['suspended', 'Your account is suspended'],
  ] as const)('shows a %s account its own page only', async (status, heading) => {
    if (status === 'rejected') answerReads([REJECTED])
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', status)))
    for (const path of ['/', '/driver', '/login', '/pending', '/rejected', '/suspended', '/wrong-app']) {
      const { href } = await open(path)
      await title(heading)
      expect(href()).toBe(`/${status}`)
      cleanup()
    }
  })

  it.each(['rejected', 'suspended'] as const)('offers support on /%s only if there is a number', async (status) => {
    answerReads([REJECTED])
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', status)))
    await open('/')
    await screen.findByRole('heading', { level: 1 })
    expect(supportLink()).toBeNull()
    cleanup()
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', status), { supportPhone: '19000' }))
    await open('/')
    await screen.findByRole('heading', { level: 1 })
    expect(supportLink()?.getAttribute('href')).toBe('tel:19000')
  })

  it('lets an account under review check again, and start once approved', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'pending')))
    const { href } = await open('/')
    await screen.findByRole('button', { name: 'Check again' })
    await press('Check again')
    await screen.findByText('We’re still reviewing your account.')
    expect(href()).toBe('/pending')

    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'active')))
    await press('Check again')
    await title('Orders')
  })

  it('moves a partner who was approved while the tab was hidden', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'pending')))
    const { href } = await open('/pending')
    await title('Your account is under review')
    await waitFor(() => expect(mocks.auth.onAuthStateChange).toHaveBeenCalled())
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'active')))
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
    await act(async () => mocks.auth.onAuthStateChange.mock.lastCall?.[0]('SIGNED_IN', { user: { id: 'user-1' } }))
    now.mockRestore()
    await title('Orders')
    expect(href()).toBe('/driver/orders')
  })

  it('does not blame the connection for the settings', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'pending'), { settingsKnown: false }))
    await open('/pending')
    await title('Your account is under review')
    await press('Check again')
    await screen.findByText('We’re still reviewing your account.')
  })

  it('says so when checking again fails', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', 'pending')))
    await open('/pending')
    await title('Your account is under review')
    mocks.getBootstrap.mockResolvedValue(unknown)
    await press('Check again')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    await title('Your account is under review')
  })

  it.each(['pending', 'rejected'] as const)('lets a %s account sign out', async (status) => {
    if (status === 'rejected') answerReads([REJECTED])
    mocks.getBootstrap.mockResolvedValue(answer(account('driver', status)))
    const { href } = await open('/')
    await screen.findByRole('button', { name: 'Sign out' })
    await press('Sign out')
    await title('Welcome to Laffa')
    expect(href()).toBe('/login')
  })
})

describe('an account that did not load', () => {
  it.each(['/', '/merchant/orders?tab=new', '/admin/orders?tab=help', '/pending', '/rejected', '/suspended', '/wrong-app'])(
    'is not taken for a guest on %s',
    async (path) => {
      mocks.getBootstrap.mockResolvedValue(unknown)
      const { href } = await open(path)
      await title('Something went wrong')
      expect(href()).toBe(path)
    },
  )

  it('opens the page on the next try', async () => {
    mocks.getBootstrap.mockResolvedValue(unknown)
    const { href } = await open('/merchant')
    await title('Something went wrong')
    // The page asks again by itself once.
    await waitFor(() => expect(mocks.getBootstrap).toHaveBeenCalledTimes(2))
    mocks.getBootstrap.mockResolvedValue(answer(account('merchant', 'active')))
    await press('Try again')
    await title('Orders')
    expect(href()).toBe('/merchant/orders?tab=new')
  })

  it.each([
    ['a merchant', answer(account('merchant', 'active')), 'Orders'],
    ['a guest', answer(null), 'Welcome to Laffa'],
  ])('leaves by itself when the page learns that it was %s', async (_, late, heading) => {
    mocks.getBootstrap.mockResolvedValueOnce(unknown).mockResolvedValue(late)
    await open('/merchant')
    await title(heading)
  })

  it('is a guest if only the settings failed', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null, { settingsKnown: false }))
    const { href } = await open('/merchant')
    await title('Welcome to Laffa')
    expect(href()).toBe('/login?redirect=%2Fmerchant')
  })

  it('does not stop anybody from signing in', async () => {
    mocks.getBootstrap.mockResolvedValue(unknown)
    await open('/login')
    await title('Welcome to Laffa')
  })
})

describe('/login', () => {
  it('speaks to partners, and has no way in for guests', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    await open('/login')
    await title('Welcome to Laffa')
    expect(screen.getByText('Sign in to manage your work with Laffa, or create a partner account.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Browse as guest' })).toBeNull()
  })

  it('asks a new partner for their work', async () => {
    mocks.getBootstrap.mockResolvedValue(answer(account('customer', 'incomplete')))
    const { href } = await open('/craftsman')
    await title('One last step')
    expect(href()).toBe('/login?step=profile')
    expect(screen.getAllByRole('radio')).toHaveLength(3)
  })

  /** Signs in with a password, as an account that loads after it. */
  async function signIn(href: string, profile: SessionProfile) {
    mocks.getBootstrap.mockResolvedValue(answer(null))
    mocks.auth.signInWithPassword.mockResolvedValue({ error: null })
    const page = await open(href)
    await title('Welcome to Laffa')
    await press('Sign in')
    await userEvent.type(await screen.findByLabelText('Mobile number'), '1012345678{Enter}')
    await title('Welcome back')
    mocks.getBootstrap.mockResolvedValue(answer(profile))
    await userEvent.type(screen.getByLabelText('Password'), 'secret123{Enter}')
    return page
  }

  it.each([
    ['/merchant', account('merchant', 'active'), 'Orders', '/merchant/orders?tab=new'],
    ['/craftsman/requests?tab=done&q=new%20ones', account('craftsman', 'active'), 'Requests', '/craftsman/requests?tab=done&q=new+ones'],
    ['/Login', account('merchant', 'active'), 'Orders', '/merchant/orders?tab=new'],
    ['/admin', account('driver', 'active'), 'Orders', '/driver/orders'],
    ['/merchant', account('merchant', 'pending'), 'Your account is under review', '/pending'],
  ])('leads from %s to the page of the account: %o', async (path, profile, heading, expected) => {
    const { href } = await signIn(path, profile)
    await title(heading)
    expect(href()).toBe(expected)
  })

  it('signs a customer out, and shows the way to the customer site', async () => {
    const { href } = await signIn('/merchant', account('customer', 'active'))
    await title('This number belongs to a customer account')
    expect(href()).toBe('/wrong-app')
    expect(mocks.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' })
  })
})

describe('/wrong-app', () => {
  it.each(['/', '/merchant', '/login'])('signs out a customer who opens %s still signed in', async (path) => {
    mocks.getBootstrap.mockResolvedValue(answer(account('customer', 'active')))
    const { href } = await open(path)
    await title('This number belongs to a customer account')
    await waitFor(() => expect(mocks.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' }))
    expect(href()).toBe('/wrong-app')
    expect(screen.getByRole('link', { name: 'Go to the Laffa site' }).getAttribute('href')).toBe('https://laffa.test')
    await press('Use another number')
    await title('Welcome to Laffa')
    expect(href()).toBe('/login')
  })
})

it('keeps every page out of search engines', async () => {
  mocks.getBootstrap.mockResolvedValue(answer(null))
  for (const path of ['/login', '/wrong-app', '/nothing-here']) {
    await open(path)
    await screen.findByRole('heading', { level: 1 })
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    cleanup()
  }
})
