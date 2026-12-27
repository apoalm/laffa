// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { bootstrapOf, customer, deviceOf, heading, network, NOW, openPage, press, refuse, type Request, resetBrowser, stubBrowser } from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const entry = (id: number, type: string, amount_cents: number, more: object = {}) => ({
  id, type, amount_cents, created_at: '2026-12-24T12:00:00Z', reason: null, payout_method: null, order: null, topup: null, statement: null, by: null, ...more,
})
let entries: object[]
let rewards: object[]
const reward = (kind: string, orders_count: number, reward_cents: number, done: number, more: object = {}) => ({
  rule_id: orders_count, kind, orders_count, reward_cents, min_order_cents: 12_000, monthly_limit: null, done, reached: false, ...more,
})

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  entries = [
    entry(4, 'order_payment_return', 3000, { order: { number: 1042 } }), entry(3, 'order_payment', -3000, { order: { number: 1042 } }),
    entry(1, 'gift', 8000, { reason: 'Welcome' }),
  ]
  rewards = [reward('monthly_orders', 10, 10_000, 7), reward('lifetime_orders', 100, 50_000, 37), reward('referral', 1, 1000, 2, { min_order_cents: 5000, monthly_limit: 10 })]
  resetBrowser({
    wallet_balances: { body: [{ balance_cents: 8000 }] }, wallet_entries: () => ({ body: entries }), 'rpc/my_rewards': () => ({ body: rewards }),
  })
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

/** The card, without the marks that keep an amount in one piece. */
const card = async () => (await heading('Your rewards')).closest('section')!
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ')
const lines = async () => within(await card()).getAllByRole('listitem').map(plain)

describe('the rewards', () => {
  it('say how far the customer is, and what it is worth', async () => {
    await openPage('/account/wallet')
    expect(await lines()).toEqual([
      'Complete 10 orders in DecemberEGP 1007 done, 3 to go. Orders from EGP 120 count.',
      'Every 100 orders on LaffaEGP 50037 done, 63 to go. Orders from EGP 120 count.',
      'Invite someoneEGP 10When they sign up with your code and get a first order of EGP 50 or more. Up to 10 invites a month.',
    ])
    const bar = screen.getByRole('progressbar', { name: 'Complete 10 orders in December' })
    expect(['aria-valuenow', 'aria-valuemin', 'aria-valuemax'].map((name) => bar.getAttribute(name))).toEqual(['7', '0', '10'])
    expect(screen.getAllByRole('progressbar')).toHaveLength(2)
  })

  it('say that this month is done', async () => {
    rewards = [reward('monthly_orders', 10, 10_000, 10, { reached: true }), reward('referral', 1, 1000, 10, { reached: true })]
    await openPage('/account/wallet')
    expect(await lines()).toEqual([
      'Complete 10 orders in DecemberEGP 100You got it this month. It starts over next month.',
      'Invite someoneEGP 10You reached this month’s limit. Friends who get their first order next month count again.',
    ])
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('10')
  })

  it('have no smallest order when every order counts', async () => {
    rewards = [reward('monthly_orders', 1, 10_000, 0, { min_order_cents: 0 }), reward('referral', 2, 1000, 0, { min_order_cents: 0 })]
    await openPage('/account/wallet')
    expect(await lines()).toEqual([
      'Complete 1 order in DecemberEGP 1000 done, 1 to go.', 'Invite someoneEGP 10When they sign up with your code and get their first order.',
    ])
  })

  it('share the code of the customer', async () => {
    const share = vi.fn(async () => {})
    // jsdom has none, like most computers.
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    onTestFinished(() => void Reflect.deleteProperty(navigator, 'share'))
    await openPage('/account/wallet')
    await press('Share your invite code')
    expect(share).toHaveBeenCalledWith({ text: 'Sign up on Laffa with my invite code: SARA2345', url: location.origin })
  })

  it('have nothing to share without a rule for it', async () => {
    rewards = [reward('monthly_orders', 10, 10_000, 7)]
    await openPage('/account/wallet')
    await card()
    expect(screen.queryByRole('button', { name: 'Share your invite code' })).toBeNull()
  })

  it('are not there when Laffa has none', async () => {
    rewards = []
    await openPage('/account/wallet')
    await screen.findByRole('list', { name: 'Activity' })
    await waitFor(() => expect(network.requests.some(({ path }) => path === 'rpc/my_rewards')).toBe(true))
    expect(screen.queryByText('Your rewards')).toBeNull()
  })

  it('that did not load are tried again, next to what did', async () => {
    network.answers['rpc/my_rewards'] = refuse()
    await openPage('/account/wallet')
    await screen.findByText('We couldn’t load this.')
    expect(await screen.findByText(/^EGP\s80$/)).toBeTruthy()
    network.answers['rpc/my_rewards'] = { body: rewards }
    await press('Try again')
    await card()
  })
})
