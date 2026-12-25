// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, findRow, heading, openPage, press, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createStore, order } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

/** The sound of the browser, as far as the page can tell. */
const sound = { state: 'suspended', canResume: true, playing: 0, loops: [] as boolean[], isClosed: false, onChange: () => {} }
class FakeAudio {
  sampleRate = 100
  destination = {}
  get state() {
    return sound.state
  }
  addEventListener = (_: string, listener: () => void) => void (sound.onChange = listener)
  removeEventListener = () => void (sound.onChange = () => {})
  // A browser that wants a new press does not refuse. It never answers.
  resume = () => (sound.canResume ? Promise.resolve(void (sound.state = 'running')) : new Promise<void>(() => {}))
  close = async () => {
    sound.isClosed = true
    sound.playing = 0
  }
  createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
  createBufferSource = () => {
    const source = {
      loop: false, buffer: null, connect() {}, disconnect() {},
      start() {
        sound.playing += 1
        sound.loops.push(source.loop)
      },
      stop: () => void (sound.playing -= 1),
    }
    return source
  }
}
const lock = { isHeld: false, requests: 0 }

let db: ReturnType<typeof createStore>
let isHidden = false
const show = (hidden: boolean) =>
  act(async () => {
    isHidden = hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
/** An order arrives, or changes on another device. */
const change = (work: () => void) =>
  act(async () => {
    work()
    db.realtime.change()
  })

beforeAll(() => {
  stubBrowser()
  vi.stubGlobal('AudioContext', FakeAudio)
  Object.defineProperty(document, 'hidden', { get: () => isHidden, configurable: true })
  Object.defineProperty(document, 'visibilityState', { get: () => (isHidden ? 'hidden' : 'visible'), configurable: true })
})
beforeEach(() => {
  screenSize.isWide = true
  isHidden = false
  Object.assign(sound, { state: 'suspended', canResume: true, playing: 0, loops: [], isClosed: false, onChange: () => {} })
  Object.assign(lock, { isHeld: false, requests: 0 })
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        lock.requests += 1
        lock.isHeld = true
        return { release: async () => void (lock.isHeld = false) }
      },
    },
  })
  db = createStore()
  db.store.hours = [{ weekday: 6, opens_at: '00:00:00', closes_at: '00:00:00' }]
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const START = 'Start receiving orders'
const start = async () => {
  await screen.findByRole('button', { name: START })
  await press(START)
  await screen.findAllByText('Receiving orders')
}

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows the orders before it may play a sound', async () => {
    db.tables.orders.push(order('a', 1042, 'pending'), order('b', 1043, 'pending'))
    await openPage('/merchant/orders')
    await findRow('Order #1042')
    expect(screen.getByRole('button', { name: START })).toBeTruthy()
    expect(screen.getByText('2 orders are waiting')).toBeTruthy()
    expect(within(screen.getByRole('navigation', { name: 'Merchant dashboard' })).getByText('2 new orders')).toBeTruthy()
    expect(sound.playing).toBe(0)
  })

  it('rings in a loop until every new order is answered, wherever that happens', async () => {
    db.tables.orders.push(order('a', 1042, 'pending'), order('b', 1043, 'pending'))
    await openPage('/merchant/orders')
    await start()
    await waitFor(() => expect(sound.playing).toBe(1))
    expect(sound.loops).toEqual([true])
    // Another device accepts one.
    await change(() => Object.assign(db.tables.orders[0]!, { status: 'accepted', prep_minutes: 20, accepted_at: '2026-12-24T10:00:00Z' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Order #1042/ })).toBeNull())
    expect(sound.playing).toBe(1)
    // The customer cancels the other.
    await change(() => Object.assign(db.tables.orders[1]!, { status: 'cancelled' }))
    await waitFor(() => expect(sound.playing).toBe(0))
  })

  it('starts to ring when an order arrives, also while nobody looks at the page', async () => {
    await openPage('/merchant/orders')
    await start()
    expect(sound.playing).toBe(0)
    await show(true)
    await change(() => db.tables.orders.push(order('a', 1042, 'pending')))
    await waitFor(() => expect(sound.playing).toBe(1))
  })

  it('finds an order that realtime did not tell about', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true })
    await openPage('/merchant/orders')
    await waitFor(() => expect(db.reads('orders').length).toBeGreaterThan(0))
    await show(true)
    db.tables.orders.push(order('a', 1042, 'pending'))
    const before = db.reads('orders').length
    await act(async () => void (await vi.advanceTimersByTimeAsync(16_000)))
    expect(db.reads('orders').length).toBeGreaterThan(before)
    await findRow('Order #1042')
  })

  it('does not say that it receives orders while it cannot ring', async () => {
    await openPage('/merchant/orders')
    await start()
    // The phone was locked, and its browser took the sound away.
    await show(true)
    sound.state = 'interrupted'
    sound.canResume = false
    await show(false)
    await screen.findByRole('button', { name: START }, { timeout: 3000 })
    expect(screen.queryByText('Receiving orders')).toBeNull()
    // Pressing it says so again, and does not turn forever.
    await press(START)
    await waitFor(() => expect(screen.getByRole('button', { name: START }).getAttribute('aria-busy')).toBeNull(), { timeout: 3000 })
  })

  it('notices when the sound is taken away while the page is in sight', async () => {
    await openPage('/merchant/orders')
    await start()
    // A phone call, for example.
    sound.state = 'interrupted'
    sound.canResume = false
    await act(async () => sound.onChange())
    await screen.findByRole('button', { name: START }, { timeout: 3000 })
  })

  it('says so too while an order is open', async () => {
    db.tables.orders.push(order('a', 1042, 'pending'))
    await openPage('/merchant/orders/a')
    await screen.findByText('The driver pays you')
    // After a reload nothing rings yet.
    await start()
    await waitFor(() => expect(sound.playing).toBe(1))
    await change(() => db.tables.orders.push(order('b', 1043, 'pending', { created_at: '2026-12-24T10:05:00Z' })))
    if (isWide) await findRow('Order #1043')
    else {
      const bar = await screen.findByRole('region', { name: 'New order' })
      expect(bar.textContent).toContain('#1043')
    }
    db.state.isDown = true
    await change(() => {})
    await screen.findByText('Not connected.', undefined, { timeout: 9000 })
    // It cannot promise that now.
    expect(screen.queryByText('Receiving orders')).toBeNull()
  }, 15_000)

  it('goes on by itself if the sound is still allowed after coming back', async () => {
    await openPage('/merchant/orders')
    await start()
    await waitFor(() => expect(lock.requests).toBe(1))
    await show(true)
    sound.state = 'suspended'
    await show(false)
    await waitFor(() => expect(lock.requests).toBe(2))
    expect(screen.queryByRole('button', { name: START })).toBeNull()
  })

  it('works on a browser that cannot keep the screen on', async () => {
    Reflect.deleteProperty(navigator, 'wakeLock')
    await openPage('/merchant/orders')
    await start()
  })

  it('says so on every page when an order arrives', async () => {
    const page = await openPage('/merchant/offers')
    await heading('Offers', 1)
    await start()
    await change(() => db.tables.orders.push(order('a', 1042, 'pending')))
    const bar = await screen.findByRole('region', { name: 'New order' })
    expect(bar.textContent).toContain('#1042')
    await userEvent.click(within(bar).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(page.path()).toBe('/merchant/orders/a'))
    expect(screen.queryByRole('region', { name: 'New order' })).toBeNull()
  })

  it('does not lose an item that is being changed when the order is opened', async () => {
    const page = await openPage('/merchant/items/p1')
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Price').value).toBe('120'))
    await userEvent.type(screen.getByLabelText('Price'), '5')
    await change(() => db.tables.orders.push(order('a', 1042, 'pending')))
    await userEvent.click(within(await screen.findByRole('region', { name: 'New order' })).getByRole('button', { name: 'Open' }))
    await screen.findByRole('dialog', { name: 'Leave without saving?' })
    expect(page.path()).toBe('/merchant/items/p1')
    await press('Keep editing')
    expect(screen.getByLabelText<HTMLInputElement>('Price').value).toBe('1205')
  })

  it('warns while the orders cannot be read, and catches up', async () => {
    await openPage('/merchant/orders')
    await start()
    db.state.isDown = true
    await change(() => db.tables.orders.push(order('a', 1042, 'pending')))
    await screen.findByText('Not connected.', undefined, { timeout: 9000 })
    db.state.isDown = false
    await change(() => {})
    await findRow('Order #1042')
    expect(screen.queryByText('Not connected.')).toBeNull()
    await waitFor(() => expect(sound.playing).toBe(1))
  }, 15_000)

  it('stops everything when the dashboard is left', async () => {
    db.tables.orders.push(order('a', 1042, 'pending'))
    await openPage('/merchant/orders')
    await start()
    await waitFor(() => expect(lock.isHeld).toBe(true))
    expect(db.realtime.isOpen).toBe(true)
    cleanup()
    await waitFor(() => expect(lock.isHeld).toBe(false))
    expect(sound).toMatchObject({ playing: 0, isClosed: true })
    expect(db.realtime.isOpen).toBe(false)
  })
})
