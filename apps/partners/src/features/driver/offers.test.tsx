// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { chimes, lock, resetSound, show, sound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, heading, openPage, press, refuse, screenSize, stubBrowser } from '../dashboard/test-kit'
import { BROKEN, createDriver, offer, order, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let driver: ReturnType<typeof createDriver>
/** Something happens in the database, and realtime says so. */
const change = (work: () => void) =>
  act(async () => {
    work()
    driver.change()
  })

beforeAll(() => {
  stubBrowser()
  stubSound()
})
beforeEach(() => {
  screenSize.isWide = true
  resetSound()
  driver = createDriver()
  mocks.client.current = driver.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('driver'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const SOUND = 'Turn on the sound'
/** Prices keep their currency on the same line. */
const plain = (text: string | null) => text?.replaceAll('\u00A0', ' ')
const available = () => screen.getByRole('switch', { name: 'Available for orders' })
const card = (n: number) => screen.findByRole('article', { name: `Grills ${n}` })
const accept = async (n: number) => {
  await userEvent.click(within(await card(n)).getByRole('button', { name: 'Accept order' }))
  return screen.findByRole('dialog', { name: 'Take this order?' })
}

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('starts with one press: available, with the sound on', async () => {
    driver.db.isAvailable = false
    driver.db.offers.push(offer(1))
    await openPage('/driver')
    await screen.findByText('You’re not available')
    expect(screen.queryByRole('article')).toBeNull()
    await press('Start receiving orders')
    await card(1)
    expect(driver.writes()).toEqual([{ path: 'drivers', body: { is_available: true } }])
    expect(available().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('You’ll hear a sound with each new order. Keep this page open.')).toBeTruthy()
    expect(lock.isHeld).toBe(true)
    // What was there already is no news.
    expect(chimes()).toBe(0)
  })

  it('stops with the switch, and the sound with it', async () => {
    driver.db.isAvailable = false
    await openPage('/driver/orders')
    await screen.findByText('You’re not available')
    await press('Start receiving orders')
    await screen.findByRole('switch')
    await userEvent.click(available())
    await screen.findByText('You’re not available')
    expect(driver.db.isAvailable).toBe(false)
    expect(lock.isHeld).toBe(false)
  })

  it('does not say that it will be heard if the browser keeps the sound', async () => {
    driver.db.isAvailable = false
    sound.canResume = false
    await openPage('/driver/orders')
    await screen.findByText('You’re not available')
    await press('Start receiving orders')
    await screen.findByRole('button', { name: SOUND }, { timeout: 3000 })
    expect(driver.db.isAvailable).toBe(true)
    expect(screen.getByText('But the sound is off, so you may miss an order.')).toBeTruthy()
  })

  it('asks for the sound after a reload, and after the phone was locked', async () => {
    await openPage('/driver/orders')
    await screen.findByRole('button', { name: SOUND })
    await press(SOUND)
    await waitFor(() => expect(screen.queryByRole('button', { name: SOUND })).toBeNull())
    await show(true)
    Object.assign(sound, { state: 'interrupted', canResume: false })
    await show(false)
    await screen.findByRole('button', { name: SOUND }, { timeout: 3000 })
  })

  it('plays once for a new order, also while nobody looks, and not again for the same', async () => {
    driver.db.offers.push(offer(1))
    await openPage('/driver/orders')
    await card(1)
    await press(SOUND)
    await waitFor(() => expect(screen.queryByRole('button', { name: SOUND })).toBeNull())
    await show(true)
    await change(() => driver.db.offers.push(offer(2)))
    await card(2)
    expect(chimes()).toBe(1)
    await change(() => {})
    await change(() => driver.db.offers.shift())
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Grills 1' })).toBeNull())
    expect(chimes()).toBe(1)
  })

  it('shows the way and the money, and nothing about the customer', async () => {
    driver.db.offers.push(offer(1), offer(2, { ready_at: '2026-01-01T00:00:00Z' }))
    await openPage('/driver/orders')
    const first = await card(1)
    for (const text of ['Grills 1', 'El Mahatta', 'El Hamra', 'EGP 252', 'EGP 267', 'EGP 15', 'Ready in 12 min']) {
      expect(within(first).getByText(text)).toBeTruthy()
    }
    expect(within(await card(2)).getByText('Should be ready')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/منى|\+?2010000/)
  })

  it('says what Laffa adds when the customer pays less, and not why', async () => {
    driver.db.offers.push(offer(1, { collect_cents: 20_700 }), offer(2))
    await openPage('/driver/orders')
    expect(within(await card(1)).getByText(/^Laffa adds EGP\s60 to your wallet after delivery$/)).toBeTruthy()
    expect(within(await card(2)).queryByText(/Laffa adds/)).toBeNull()
    const sheet = await accept(1)
    expect(plain(sheet.textContent)).toContain('and collect EGP 207 from the customer. Laffa adds EGP 60 to your wallet after delivery')
    expect(document.body.textContent).not.toMatch(/coupon|discount|balance/i)
  })

  it('says that there is nothing to collect', async () => {
    driver.db.offers.push(offer(1, { collect_cents: 0 }))
    await openPage('/driver/orders')
    await card(1)
    const sheet = await accept(1)
    expect(plain(sheet.textContent)).toContain(
      'You pay the store EGP 252 from your own money at pickup. The customer pays nothing, and Laffa adds EGP 267 to your wallet.',
    )
  })

  it('takes an order after a question with the money in it', async () => {
    driver.db.offers.push(offer(1))
    const page = await openPage('/driver/orders')
    const sheet = await accept(1)
    expect(plain(sheet.textContent)).toContain('You pay the store EGP 252 from your own money at pickup, and collect EGP 267 from the customer.')
    expect(driver.writes()).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, I’ll take it' }))
    await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(1)}`))
    await screen.findByText('Order #1001 is yours.')
    expect(driver.writes()).toEqual([{ path: 'rpc/claim_order', body: { p_order_id: uuid(1) } }])
  })

  it('knows that it has the order when only the answer got lost', async () => {
    driver.db.offers.push(offer(1))
    const page = await openPage('/driver/orders')
    const sheet = await accept(1)
    driver.db.answer = () => {
      driver.db.answer = null
      driver.db.offers.shift()
      driver.db.orders.push(order(1, 'driver_assigned'))
      return { status: 500, body: {} }
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, I’ll take it' }))
    await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(1)}`), { timeout: 3000 })
  })

  it('opens the order that it took, also if the list cannot be read after it', async () => {
    driver.db.offers.push(offer(1))
    const page = await openPage('/driver/orders')
    const sheet = await accept(1)
    driver.db.answerRead = (path, query) => (path === 'orders' && !query.id ? BROKEN : undefined)
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, I’ll take it' }))
    await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(1)}`))
    expect(screen.queryByText(/Somebody took/)).toBeNull()
  })

  it('never says that somebody took an order that is with the driver', async () => {
    driver.db.offers.push(offer(1))
    const page = await openPage('/driver/orders')
    await accept(1)
    // The answer got lost. The offers are read again first, and the orders in hand are still those from before.
    driver.db.answerRead = (path, query) => (path === 'orders' && !query.id ? { body: [] } : undefined)
    await change(() => {
      driver.db.offers.shift()
      driver.db.orders.push(order(1, 'driver_assigned'))
    })
    await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(1)}`))
    expect(screen.queryByText(/Somebody took/)).toBeNull()
  })

  it('says nothing about an order while it cannot know', async () => {
    driver.db.offers.push(offer(1))
    await openPage('/driver/orders')
    await accept(1)
    driver.db.answerRead = (path, query) => (path === 'orders' && query.id ? BROKEN : undefined)
    await change(() => driver.db.offers.shift())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await heading('No orders available')
    expect(screen.queryByText(/Somebody took/)).toBeNull()
  })

  it('gives the true reason if the driver may take nothing any more while the question is open', async () => {
    driver.db.offers.push(offer(1))
    await openPage('/driver/orders')
    await accept(1)
    await change(() => void (driver.db.hasBalance = false))
    await heading('Your balance is too low')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(/Somebody took/)).toBeNull()
  })

  it('does not promise orders to a driver whose balance is too low', async () => {
    driver.db.hasBalance = false
    await openPage('/driver/orders?tab=mine')
    await screen.findByRole('switch')
    await press(SOUND)
    await waitFor(() => expect(screen.queryByRole('button', { name: SOUND })).toBeNull())
    expect(screen.getByText('Your balance is too low')).toBeTruthy()
    expect(screen.queryByText(/You’ll hear a sound/)).toBeNull()
    expect(screen.queryByText('Available and receiving orders')).toBeNull()
  })

  it('leads a driver who is suspended to the page that says so, and makes up nothing about the orders', async () => {
    driver.db.orders.push(order(8, 'picked_up'))
    const page = await openPage('/driver/orders')
    await screen.findByRole('radio', { name: 'Mine 1' })
    const active = bootstrapFor('driver')
    mocks.getBootstrap.mockResolvedValue({ ...active, profile: { ...active.profile!, status: 'suspended' } })
    driver.db.answerRead = (path) => (path === 'rpc/my_driving' ? refuse('not_allowed') : { body: [] })
    await change(() => {})
    await heading('Your account is suspended')
    expect(page.path()).toBe('/suspended')
    expect(screen.queryByText(/any more/)).toBeNull()
  })

  it('says that somebody was faster', async () => {
    driver.db.offers.push(offer(1), offer(2))
    await openPage('/driver/orders')
    const sheet = await accept(1)
    driver.db.answer = () => {
      driver.db.offers.shift()
      return refuse('order_taken')
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, I’ll take it' }))
    await screen.findByText('Somebody took this order. Look at the next one.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('article', { name: 'Grills 1' })).toBeNull()
    await card(2)
  })

  it('says so too while the question is still open', async () => {
    driver.db.offers.push(offer(1))
    await openPage('/driver/orders')
    await accept(1)
    await change(() => driver.db.offers.shift())
    await screen.findByText('Somebody took this order. Look at the next one.')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says why there is nothing to take, and notices when that changes', async () => {
    const page = await openPage('/driver/orders?tab=offers')
    await heading('No orders available')
    expect(screen.getByText('When a store in El Qusiya accepts an order, you’ll hear the sound and see it here.')).toBeTruthy()
    await change(() => driver.db.orders.push(order(8, 'driver_assigned'), order(9, 'picked_up')))
    await heading('You have as many orders as allowed')
    await change(() => {
      driver.db.orders.pop()
      driver.db.hasBalance = false
    })
    await heading('Your balance is too low')
    expect(screen.getByText('The fee is EGP 3 for each order, and your balance has to cover all the ones you have. Add money to see orders.')).toBeTruthy()
    // Another phone of the driver stops.
    await change(() => void (driver.db.isAvailable = false))
    await screen.findByText('You’re not available')
    expect(page.path()).toBe('/driver/orders')
  })

  it('warns while the orders cannot be read, and catches up', async () => {
    await openPage('/driver/orders')
    await heading('No orders available')
    driver.db.isDown = true
    await change(() => driver.db.offers.push(offer(1)))
    await screen.findByText('Not connected.', undefined, { timeout: 9000 })
    expect(screen.getByText('You’ll hear new orders once you’re connected.')).toBeTruthy()
    driver.db.isDown = false
    await change(() => {})
    await card(1)
    expect(screen.queryByText('Not connected.')).toBeNull()
  }, 15_000)

  it('finds an order that realtime did not tell about', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true })
    await openPage('/driver/orders')
    await heading('No orders available')
    await show(true)
    driver.db.offers.push(offer(1))
    await act(async () => void (await vi.advanceTimersByTimeAsync(16_000)))
    await card(1)
  })

  it('opens with the orders in hand, and does not jump away later', async () => {
    driver.db.orders.push(order(8, 'driver_assigned'))
    const page = await openPage('/driver')
    await screen.findByRole('radio', { name: 'Mine 1', checked: true })
    cleanup()
    driver.db.orders = []
    driver.db.offers.push(offer(1))
    await openPage('/driver')
    await card(1)
    await change(() => driver.db.orders.push(order(8, 'driver_assigned')))
    await screen.findByRole('radio', { name: 'Mine 1' })
    await card(1)
    expect(page.path()).toBe('/driver/orders')
  })

  it('stops everything when the dashboard is left', async () => {
    await openPage('/driver/orders')
    await screen.findByRole('button', { name: SOUND })
    await press(SOUND)
    await waitFor(() => expect(lock.isHeld).toBe(true))
    expect(driver.isListening()).toBe(true)
    cleanup()
    await waitFor(() => expect(lock.isHeld).toBe(false))
    expect(sound.isClosed).toBe(true)
    expect(driver.isListening()).toBe(false)
  })

  it('says when the dashboard cannot be loaded', async () => {
    driver.db.isDown = true
    await openPage('/driver/orders')
    const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 9000 })
    driver.db.isDown = false
    await userEvent.click(retry)
    await heading('No orders available')
  }, 15_000)
})

describe('the account', () => {
  const fact = async (name: string) => (await screen.findByText(name)).nextElementSibling?.textContent?.replaceAll('\u00A0', ' ')

  it('shows the terms in the free period', async () => {
    await openPage('/driver/account')
    await expect(fact('Name')).resolves.toBe('Hoda')
    await expect(fact('Mobile number')).resolves.toBe('+20 10 1234 5678')
    await expect(fact('Center')).resolves.toBe('El Qusiya')
    await expect(fact('No fees until')).resolves.toBe('24 Feb 2100')
    await expect(fact('Laffa’s fee after that')).resolves.toBe('EGP 3 for each order')
    expect(screen.getByRole('link', { name: 'Contact customer support' }).getAttribute('href')).toBe('tel:19000')
    expect(screen.getAllByRole('button', { name: 'Sign out' }).length).toBeGreaterThan(0)
  })

  it.each([['over', '2026-01-01T00:00:00Z'], ['missing', null]])('shows only the fee when the free period is %s', async (_, freeUntil) => {
    driver.db.freeUntil = freeUntil
    await openPage('/driver/account')
    await expect(fact('Laffa’s fee')).resolves.toBe('EGP 3 for each order')
    expect(screen.queryByText('No fees until')).toBeNull()
  })

  it('has no way to call if there is no number', async () => {
    mocks.getBootstrap.mockResolvedValue({ ...bootstrapFor('driver'), supportPhone: null })
    await openPage('/driver/account')
    await fact('Name')
    expect(screen.queryByRole('link', { name: 'Contact customer support' })).toBeNull()
  })
})
