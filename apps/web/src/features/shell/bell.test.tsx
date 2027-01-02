// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapOf, choosePlace, customer, deviceOf, heading, network, openPage, press, type Request, resetBrowser, stubBrowser } from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const ORDER = '00000000-0000-4000-8000-0000000000aa'
const line = (id: number, kind: string, more: object = {}) => ({
  id, kind, subject_id: ORDER, details: { number: 1000 + id, count: 20 }, created_at: new Date().toISOString(), read_at: null, ...more,
})
/** The other language, as the button of old was named. */
const languageButton = () => screen.queryByRole('button', { name: 'العربية' })
const signInAs = (profile: Parameters<typeof bootstrapOf>[0]) => {
  mocks.client.current = deviceOf(profile?.id ?? null)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(profile))
}
const width = { isWide: true }

beforeAll(stubBrowser)
beforeEach(() => {
  resetBrowser({
    notifications: ({ query }: Request) => ({ body: [line(2, 'order_accepted'), ...(query.read_at ? [] : [line(1, 'reward', { read_at: '2027-01-01T00:00:00Z', details: { price_cents: 1500 } })])] }),
  })
  choosePlace(7, 3)
  width.isWide = true
  window.matchMedia = ((media: string) => ({ matches: media.includes('min-width') && width.isWide, media, addEventListener() {}, removeEventListener() {} })) as never
  signInAs(customer)
})
afterEach(cleanup)

describe('a customer', () => {
  it('has the bell at the end of the header of a laptop, with a list', async () => {
    const page = await openPage('/')
    const bell = await screen.findByRole('button', { name: 'Notifications, 1 new' }, { timeout: 5000 })
    expect(languageButton()).toBeNull()
    await userEvent.click(bell)
    const list = within(await screen.findByRole('dialog', { name: 'Notifications' }))
    expect(await list.findByText(/^The store accepted order/)).toBeTruthy()
    expect(list.getAllByRole('button')).toHaveLength(2)
    await waitFor(() => expect(network.requests.find(({ path }) => path === 'rpc/read_notifications')?.body).toEqual({ p_until: 2 }))
    await userEvent.click(list.getByRole('button', { name: /The store accepted order/ }))
    await waitFor(() => expect(page.href()).toBe(`/orders/${ORDER}`))
  })

  it.each(['/', '/account'])('has it on a phone too, where the button of the language was: %s', async (href) => {
    width.isWide = false
    const page = await openPage(href)
    // A phone hides the header of a laptop, and a test does not.
    const [bell] = await screen.findAllByRole('link', { name: 'Notifications, 1 new' }, { timeout: 5000 })
    expect(languageButton()).toBeNull()
    await userEvent.click(bell!)
    await heading('Notifications', 1)
    expect(page.href()).toBe('/notifications')
    expect(await screen.findByText(/^The store accepted order/)).toBeTruthy()
    await press('Back')
    await waitFor(() => expect(page.href()).toBe(href))
  })

  it('still changes the language in the account', async () => {
    await openPage('/account')
    expect(await screen.findByRole('button', { name: /^Language/ }, { timeout: 5000 })).toBeTruthy()
  })
})

describe('a guest', () => {
  beforeEach(() => signInAs(null))

  it.each(['/', '/account'])('has no bell, and no button of the language in the header: %s', async (href) => {
    await openPage(href)
    await screen.findAllByRole('link', { name: 'Account' }, { timeout: 5000 })
    expect(screen.queryByRole('button', { name: /^Notifications/ })).toBeNull()
    expect(screen.queryByRole('link', { name: /^Notifications/ })).toBeNull()
    expect(languageButton()).toBeNull()
    expect(network.requests.some(({ path }) => path === 'notifications')).toBe(false)
  })

  it('signs in before the page of the notifications, and comes back to it', async () => {
    const page = await openPage('/notifications')
    await waitFor(() => expect(page.href()).toBe('/login?redirect=%2Fnotifications'), { timeout: 5000 })
  })

  it.each(['/town', '/login'])('may change the language before there is an account: %s', async (href) => {
    await openPage(href)
    await waitFor(() => expect(languageButton()).not.toBeNull(), { timeout: 5000 })
  })

  it('finds no such button on a page that does not exist', async () => {
    await openPage('/nowhere')
    await heading('This page doesn’t exist', 1)
    expect(languageButton()).toBeNull()
  })
})
