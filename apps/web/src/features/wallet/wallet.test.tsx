// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { bootstrapOf, customer, deviceOf, heading, network, NOW, openPage, press, refuse, type Request, resetBrowser, stubBrowser } from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const entry = (id: number, type: string, amount_cents: number, more: object = {}) => ({
  id, type, amount_cents, created_at: '2026-12-24T12:00:00Z', reason: null, payout_method: null, order: null, topup: null, statement: null, by: null, ...more,
})
let entries: object[]

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  entries = [
    entry(4, 'order_payment_return', 3000, { order: { number: 1042 } }), entry(3, 'order_payment', -3000, { order: { number: 1042 } }),
    entry(1, 'gift', 8000, { reason: 'Welcome' }),
  ]
  resetBrowser({ wallet_balances: { body: [{ balance_cents: 8000 }] }, wallet_entries: () => ({ body: entries }) })
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('is on the account page, with what is in it', async () => {
  await openPage('/account')
  const link = await screen.findByRole('link', { name: /^My wallet/ })
  expect(link.getAttribute('href')).toBe('/account/wallet')
  await waitFor(() => expect(link.textContent).toMatch(/EGP\s80$/))
})

it('shows no zero when the balance did not load', async () => {
  network.answers.wallet_balances = refuse()
  await openPage('/account')
  const link = await screen.findByRole('link', { name: /^My wallet/ })
  await waitFor(() => expect(network.requests.some(({ path }) => path === 'wallet_balances')).toBe(true))
  expect(link.textContent).toBe('My wallet')
})

it('has the balance and what moved, and only that of its owner', async () => {
  await openPage('/account/wallet')
  await heading('My wallet', 1)
  const balance = (await screen.findByText('Your balance')).closest('section')!
  expect(balance.textContent).toMatch(/EGP\s80Use it in the cart for any store order\. It can’t be cashed out or used for home services\.$/)
  // Nobody sends money in here.
  expect(within(balance).queryByRole('link')).toBeNull()
  const list = await screen.findByRole('list', { name: 'Activity' })
  expect(within(list).getAllByRole('listitem')).toHaveLength(3)
  const reads = network.requests.filter(({ path }) => path.startsWith('wallet_'))
  expect(reads.every(({ query }: Request) => query.profile_id === 'eq.user-1')).toBe(true)
})

it('is new', async () => {
  network.answers.wallet_balances = { body: [] }
  entries = []
  await openPage('/account/wallet')
  expect(await screen.findByText('Rewards and refunds show up here.')).toBeTruthy()
  expect((await screen.findByText('Your balance')).closest('section')?.textContent).toMatch(/EGP\s0/)
})

it('did not load, and is tried again', async () => {
  network.answers.wallet_balances = refuse()
  await openPage('/account/wallet')
  await screen.findAllByText('We couldn’t load this.')
  expect(screen.queryByText(/EGP\s0/)).toBeNull()
  network.answers.wallet_balances = { body: [{ balance_cents: 8000 }] }
  await press('Try again')
  expect(await screen.findByText(/^EGP\s80$/)).toBeTruthy()
})

it('sends a guest to sign in, and back', async () => {
  mocks.client.current = deviceOf(null)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
  const page = await openPage('/account/wallet')
  await waitFor(() => expect(page.href()).toBe('/login?redirect=%2Faccount%2Fwallet'))
})
