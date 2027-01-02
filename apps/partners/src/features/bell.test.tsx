// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import type { AppRole, Locale } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createCraftsman } from './craftsman/test-kit'
import { bootstrapFor, heading, openPage, press, resize, screenSize, stubBrowser } from './dashboard/test-kit'
import { createDriver } from './driver/test-kit'
import { createStore } from './merchant/test-kit'

// What stands at the top of the dashboards, and where the language went that stood there before.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown }, setLocale: vi.fn() }))
vi.mock('../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('../lib/locale.functions', () => ({ setLocale: mocks.setLocale }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const SETTINGS: Record<string, object> = {
  app_settings: { default_locale: 'ar', support_phone: null },
  platform_settings: {
    default_commission_bps: 1000, driver_fee_cents: 350, subscription_cents: null, free_months: 2, merchant_response_minutes: 10, driver_accept_minutes: 15,
    craftsman_accept_minutes: 30, complaint_hours: 24, review_days: 7, failed_orders_alert: 3, quote_minutes: 120, instapay_address: null, vodafone_cash_number: null,
  },
}
const clientOf = {
  merchant: () => createStore().client, driver: () => createDriver().client, craftsman: () => createCraftsman().client,
  admin: () => createStubClient(({ path }) => ({ body: SETTINGS[path] ?? [], headers: { 'content-range': '*/0' } })).client,
}
type Partner = keyof typeof clientOf

const ORDER = '00000000-0000-4000-8000-0000000000aa'
const line = (id: number, kind: string, more: object = {}) => ({
  id, kind, subject_id: ORDER, details: { number: 1000 + id, price_cents: 25200 }, created_at: new Date().toISOString(), read_at: null, ...more,
})

/** Signs in with this under the bell. The databases of the other tests know nothing of it. */
function signIn(role: Partner, lines: object[] = []) {
  const client = clientOf[role]()
  const bell = createStubClient(({ path, query }) => (path === 'notifications' ? { body: query.read_at ? lines.filter((one) => !(one as { read_at: unknown }).read_at) : lines } : {}))
  const { from, rpc } = client
  mocks.client.current = Object.assign(client, {
    from: (table: string) => (table === 'notifications' ? bell.client.from(table as never) : from.call(client, table as never)),
    rpc: (name: string, ...more: unknown[]) => (name === 'read_notifications' ? bell.client.rpc(name as never, ...(more as [never])) : (rpc as (...all: unknown[]) => unknown).call(client, name, ...more)),
  })
  mocks.getBootstrap.mockResolvedValue(bootstrapFor(role satisfies AppRole))
  return { reads: () => bell.calls.filter(({ path }) => path === 'rpc/read_notifications').map(({ body }) => body) }
}
const inMain = () => within(screen.getByRole('main'))
/** The other language, as the button of old was named. */
const languageButton = () => screen.queryByRole('button', { name: 'العربية' })

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  mocks.setLocale.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

const both = [['a laptop', true], ['a phone', false]] as const

describe.each(both)('the language, on %s', (_, isWide) => {
  beforeEach(() => void (screenSize.isWide = isWide))

  it.each([['merchant', '/merchant/store/account'], ['driver', '/driver/account'], ['craftsman', '/craftsman/account'], ['admin', '/admin/settings']] as const)(
    'of a %s is changed on their own page',
    async (role, href) => {
      signIn(role)
      await openPage(href)
      // The first page of a role loads its code, and while it does, another main stands in its place.
      const row = await waitFor(() => inMain().getByRole('button', { name: /^Language/ }), { timeout: 5000 })
      if (role === 'admin') expect(row.textContent).toContain('Only for your own dashboard.')
      await userEvent.click(row)
      await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
      expect(mocks.setLocale).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ data: 'ar' satisfies Locale }))
      expect(within(screen.getByRole('main')).getByRole('button', { name: /^اللغة/ }).textContent).toContain('العربي')
    },
  )

  it('changes without taking away what is written and not saved', async () => {
    signIn('merchant')
    await openPage('/merchant/store/account')
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Hoda'))
    await userEvent.type(screen.getByLabelText('Name'), ' Said')
    await userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: /^Language/ }))
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
    expect(screen.getByLabelText<HTMLInputElement>('الاسم').value).toBe('Hoda Said')
  })
})

const HOMES = [['merchant', '/merchant/orders'], ['driver', '/driver/orders'], ['craftsman', '/craftsman/requests'], ['admin', '/admin/orders']] as const

describe('the bell', () => {
  it.each(HOMES)('of a %s stands beside the name of Laffa on a laptop, in the place of no other button', async (role, href) => {
    signIn(role, [line(2, 'topup_approved'), line(1, 'topup_approved', { read_at: '2027-01-01T00:00:00Z' })])
    await openPage(href)
    const bell = await screen.findByRole('button', { name: 'Notifications, 1 new' }, { timeout: 5000 })
    expect(bell.parentElement!.textContent).toContain('لفه')
    expect(screen.getAllByRole('button', { name: /^Notifications/ })).toHaveLength(1)
    expect(languageButton()).toBeNull()
  })

  it.each(HOMES)('of a %s is in the header of a phone, and leads to a page that has none', async (role, href) => {
    screenSize.isWide = false
    signIn(role, [line(1, 'topup_approved')])
    const page = await openPage(href)
    const bell = await waitFor(() => inMain().getByRole('link', { name: 'Notifications, 1 new' }), { timeout: 5000 })
    expect(languageButton()).toBeNull()
    await userEvent.click(bell)
    await heading('Notifications', 1)
    expect(page.path()).toBe(`/${role}/notifications`)
    expect(inMain().queryByRole('link', { name: /^Notifications/ })).toBeNull()
    // Like an order that is open, it takes the whole screen.
    expect(screen.getByRole('navigation').parentElement!.className).toContain('max-lg:hidden')
    expect(await screen.findByText('Your money was added')).toBeTruthy()
    await press('Back')
    await waitFor(() => expect(page.path()).toBe(href))
  })

  it('leads home from its page for somebody who came with a link', async () => {
    screenSize.isWide = false
    signIn('driver')
    const page = await openPage('/driver/notifications')
    await heading('Notifications', 1)
    await press('Back')
    await waitFor(() => expect(page.path()).toBe('/driver/orders'))
  })
})

describe('somebody who writes', () => {
  const address = () => screen.getByLabelText<HTMLInputElement>('Address').value
  /** With something in a form that is not saved, and the list of the bell open. */
  async function write() {
    const { reads } = signIn('merchant', [line(1, 'order_new')])
    const page = await openPage('/merchant/store/details')
    await userEvent.type(await screen.findByLabelText('Address', undefined, { timeout: 5000 }), ' 5')
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 new' }))
    const list = await screen.findByRole('dialog', { name: 'Notifications' })
    await within(list).findByText(/^New order/)
    await waitFor(() => expect(reads()).toEqual([{ p_until: 1 }]))
    return { page, list }
  }

  it('looks at the list, and goes on', async () => {
    await write()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(address()).toBe('شارع الجيش 5')
  })

  it('loses nothing when the window gets narrow while the list is open', async () => {
    await write()
    resize(false)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(address()).toBe('شارع الجيش 5')
  })

  it('is asked before a line leads away, and may stay', async () => {
    const { page, list } = await write()
    await userEvent.click(within(list).getByRole('button', { name: /New order/ }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Leave without saving?' }))
    expect(page.path()).toBe('/merchant/store/details')
    await userEvent.click(sheet.getByRole('button', { name: 'Keep editing' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(page.path()).toBe('/merchant/store/details')
    expect(address()).toBe('شارع الجيش 5')
  })
})

describe('the button of the language', () => {
  const bootstrap = bootstrapFor('driver')
  it.each([
    ['the sign-in page', null, '/login'], ['a suspended account', 'suspended', '/suspended'], ['an account that waits', 'pending', '/pending'],
    ['an account of the other site', 'customer', '/wrong-app'],
  ] as const)('stays for %s, which has no account page here', async (_, who, href) => {
    signIn('driver')
    const profile = who === 'customer' ? { ...bootstrap.profile!, role: 'customer' as const } : { ...bootstrap.profile!, status: who ?? 'active' }
    mocks.getBootstrap.mockResolvedValue({ ...bootstrap, profile: who && profile })
    await openPage(href)
    await waitFor(() => expect(languageButton()).not.toBeNull(), { timeout: 5000 })
    expect(screen.queryByRole('button', { name: /^Notifications/ })).toBeNull()
  })

  it('is not on a page that does not exist', async () => {
    signIn('driver')
    await openPage('/driver/nowhere')
    await heading('This page doesn’t exist', 1)
    expect(languageButton()).toBeNull()
  })
})
