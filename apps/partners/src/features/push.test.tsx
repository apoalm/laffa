// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { ANDROID, fakeBrowser, iphone, KEY, LAPTOP, resetBrowser } from '@laffa/web-core/push/fake-browser'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createCraftsman } from './craftsman/test-kit'
import { resetSound, sound, stubSound } from './dashboard/sound-kit'
import { bootstrapFor, heading, openPage, press, screenSize, stubBrowser } from './dashboard/test-kit'
import { createDriver } from './driver/test-kit'
import { createStore } from './merchant/test-kit'

// Where partners are asked for notifications, and where they turn them on and off. What a device can do is in web-core.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

beforeAll(() => {
  stubBrowser()
  stubSound()
  vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY)
})
beforeEach(() => {
  screenSize.isWide = false
  resetSound()
})
afterEach(() => {
  cleanup()
  resetBrowser()
  toast.dismiss()
})

/** The databases of the other tests do not know devices. */
const useClient = (client: object) => {
  const { rpc } = client as { rpc: (name: string, ...more: unknown[]) => unknown }
  mocks.client.current = Object.assign(client, {
    rpc: (name: string, ...more: unknown[]) => (name.endsWith('push_device') ? Promise.resolve({ data: null, error: null }) : rpc.call(client, name, ...more)),
  })
}

const both = [['a laptop', true], ['a phone', false]] as const
const TITLE = { merchant: 'Don’t miss an order', driver: 'Don’t miss an order', craftsman: 'Don’t miss a request' }
const card = (name: string) => screen.queryByRole('group', { name })
const toggle = () => screen.findByRole('switch', { name: 'Notifications on this device' })
/** It shows the answer at once, and takes the next press only when that is saved. */
const isSettled = (isOn: boolean) =>
  waitFor(async () => {
    const button = await toggle()
    expect([button.getAttribute('aria-checked'), button.getAttribute('aria-busy')]).toEqual([String(isOn), null])
  })
const START = 'Start receiving orders'

/** Signs in as a partner who is not receiving yet. */
function signIn(role: 'merchant' | 'driver' | 'craftsman') {
  mocks.getBootstrap.mockResolvedValue(bootstrapFor(role))
  if (role === 'merchant') {
    const db = createStore()
    db.store.hours = [{ weekday: 6, opens_at: '00:00:00', closes_at: '00:00:00' }]
    useClient(db.client)
    return db
  }
  const db = role === 'driver' ? createDriver() : createCraftsman()
  ;(db as { db: { isAvailable: boolean } }).db.isAvailable = false
  useClient((db as { client: object }).client)
  return db
}
const PAGES = { merchant: '/merchant/orders', driver: '/driver/orders', craftsman: '/craftsman/requests' }
const LIVE = { merchant: 'Receiving orders', driver: 'You’re available', craftsman: 'You’re available' }
/** Opens the page of the work, and starts it. */
async function work(role: keyof typeof PAGES) {
  signIn(role)
  await openPage(PAGES[role])
  const start = await screen.findByRole('button', { name: role === 'craftsman' ? /^Start receiving/ : START })
  // Work comes first. Nobody is asked for anything else before it.
  expect(card(TITLE[role])).toBeNull()
  await userEvent.click(start)
  await screen.findAllByText(LIVE[role])
}

describe.each(both)('the card that asks, on %s', (_, isWide) => {
  beforeEach(() => void (screenSize.isWide = isWide))

  it.each(['merchant', 'driver', 'craftsman'] as const)('comes once a %s has started, and goes when it is on', async (role) => {
    const browser = fakeBrowser({ userAgent: isWide ? LAPTOP : ANDROID })
    await work(role)
    await waitFor(() => expect(card(TITLE[role])).not.toBeNull())
    expect(browser.requestPermission).not.toHaveBeenCalled()
    await userEvent.click(within(card(TITLE[role])!).getByRole('button', { name: 'Turn on notifications' }))
    await screen.findByText('Notifications are on for this device.')
    expect(card(TITLE[role])).toBeNull()
    expect(browser.subscription).not.toBeNull()
  })

  it.each([['blocked', { permission: 'denied' as const }], ['not possible', { hasPush: false }]])('does not come where it is %s', async (_state, options) => {
    fakeBrowser(options)
    await work('merchant')
    expect(card(TITLE.merchant)).toBeNull()
  })
})

it('tells a merchant at a laptop to keep the browser open, and one with a phone that the page may close', async () => {
  screenSize.isWide = true
  fakeBrowser({ userAgent: LAPTOP })
  await work('merchant')
  await screen.findByText('Every new order reaches you while you’re on another page. Keep the browser open, even minimized.')
  expect(screen.getByText('Keep this page open to hear new orders')).toBeTruthy()
  await press('Turn on notifications')
  await screen.findByText('Keep the browser open, even minimized')
  cleanup()
  resetBrowser()
  resetSound()
  screenSize.isWide = false
  fakeBrowser({ userAgent: ANDROID })
  await work('merchant')
  await screen.findByText('Every new order reaches you, even when this page is closed.')
})

it('shows a merchant with an iPhone the steps', async () => {
  fakeBrowser({ userAgent: iphone('17.5'), standalone: false, hasPush: false })
  await work('merchant')
  await userEvent.click(await screen.findByRole('button', { name: 'Show me how' }))
  await screen.findByRole('dialog', { name: 'Add Laffa to your Home Screen' })
})

it.each([['driver', 'order'], ['craftsman', 'request']] as const)('says what a %s can count on: the sound, the notification, or only the second', async (role, thing) => {
  fakeBrowser()
  await work(role)
  await screen.findByText(`You’ll hear a sound with each new ${thing}. Keep this page open.`)
  await userEvent.click(await screen.findByRole('button', { name: 'Turn on notifications' }))
  await screen.findByText(`You’ll hear a sound with each new ${thing}. If you close this page, you’ll get a notification.`)
  // The browser took the sound away.
  sound.state = 'interrupted'
  sound.canResume = false
  await act(async () => sound.onChange())
  await screen.findByText('The sound is off, but notifications are on.', undefined, { timeout: 3000 })
  expect(screen.getByRole('button', { name: 'Turn on the sound' })).toBeTruthy()
})

describe.each(both)('the switch, on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
    fakeBrowser({ userAgent: isWide ? LAPTOP : ANDROID })
  })

  it.each([
    ['merchant', '/merchant/store/account', 'new orders, orders Laffa cancels, and your money.'],
    ['driver', '/driver/account', 'available orders, orders Laffa gives you or cancels, your money, and answers to your complaints.'],
    ['craftsman', '/craftsman/account', /^new requests, requests Laffa gives you, cancelled ones/],
  ] as const)('is in the account of a %s, with what they get', async (role, href, gets) => {
    signIn(role)
    await openPage(href)
    await userEvent.click(await toggle())
    await isSettled(true)
    expect(screen.getByText(gets)).toBeTruthy()
    await userEvent.click(await toggle())
    await isSettled(false)
  })

  it('tells a pharmacy about its prescriptions too', async () => {
    const db = signIn('merchant') as ReturnType<typeof createStore>
    Object.assign(db.store.section!, { allows_prescription: true })
    await openPage('/merchant/store/account')
    await userEvent.click(await toggle())
    await screen.findByText(/new prescriptions, messages from customers, prices they accept/)
  })

  it('is the first thing in the settings of an admin, who is not asked among the orders', async () => {
    const rows: Record<string, object> = {
      app_settings: { default_locale: 'ar', support_phone: null },
      platform_settings: {
        default_commission_bps: 1000, driver_fee_cents: 350, subscription_cents: null, free_months: 2, merchant_response_minutes: 10, driver_accept_minutes: 15,
        craftsman_accept_minutes: 30, complaint_hours: 24, review_days: 7, failed_orders_alert: 3, quote_minutes: 120, instapay_address: null, vodafone_cash_number: null,
      },
    }
    const { client } = createStubClient(({ path, method }) => (method === 'GET' || method === 'POST' ? { body: rows[path] ?? [], headers: { 'content-range': '*/0' } } : {}))
    useClient(client)
    mocks.getBootstrap.mockResolvedValue(bootstrapFor('admin'))
    await openPage('/admin/settings')
    await heading('General')
    expect(screen.getByText('Off. You only hear of things in the dashboard.')).toBeTruthy()
    expect((await toggle()).compareDocumentPosition(screen.getByRole('heading', { name: 'General' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(await toggle())
    await screen.findByText(/orders and requests that need you/)
    expect(screen.queryByText(/on your phone too/)).toBeNull()
    cleanup()
    localStorage.clear()
    await openPage('/admin/orders')
    await heading('Orders', 1)
    expect(screen.queryByRole('button', { name: 'Turn on notifications' })).toBeNull()
  })
})

const SENT = { submitted_at: '2026-12-24T10:00:00Z', reviewed_at: null, rejection_reason: null, center_id: 1, trade_ids: [] }

describe('somebody who waits for an answer', () => {
  const wait = async () => {
    const bootstrap = bootstrapFor('driver')
    useClient(createStubClient(({ path }) => ({ body: path === 'rpc/my_partner_application' ? [SENT] : [] })).client)
    mocks.getBootstrap.mockResolvedValue({ ...bootstrap, profile: { ...bootstrap.profile!, status: 'pending' } })
    await openPage('/pending')
    await heading('Your account is under review')
  }
  const names = () => screen.getAllByRole('button').map((button) => button.textContent)

  it.each([[ANDROID, 'even if this page is closed.'], [LAPTOP, 'while the browser is open.']])('can ask to be told: %s', async (userAgent, until) => {
    fakeBrowser({ userAgent })
    await wait()
    await press('Notify me when you reply')
    await screen.findByText(`You’ll get a notification as soon as we reply, ${until}`)
    expect(screen.queryByRole('button', { name: 'Notify me when you reply' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy()
  })

  it('is not sent to an account page that they do not have yet', async () => {
    fakeBrowser({ answer: 'denied' })
    await wait()
    await press('Notify me when you reply')
    await screen.findByText('Your browser blocks notifications from Laffa.')
    expect(screen.queryByText(/“Account”/)).toBeNull()
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('learns how to allow it in a browser that refuses', async () => {
    fakeBrowser({ permission: 'denied' })
    await wait()
    await screen.findByText('Your browser blocks notifications from Laffa.')
    await press('How do I allow them?')
    await screen.findByRole('dialog', { name: 'Allow notifications from Laffa' })
  })

  it('has an iPhone with other steps: this page asks again after them', async () => {
    fakeBrowser({ userAgent: iphone('17.5'), standalone: false, hasPush: false })
    await wait()
    await press('Notify me when you reply')
    const sheet = within(await screen.findByRole('dialog', { name: 'Add Laffa to your Home Screen' }))
    expect(sheet.getAllByRole('listitem')).toHaveLength(3)
  })

  it('sees the page as it was where there are no notifications', async () => {
    fakeBrowser({ hasPush: false })
    await wait()
    expect(names().filter((name) => name !== 'ع')).toEqual(['Check again', 'Sign out'])
  })
})
