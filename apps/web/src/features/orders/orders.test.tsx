// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { toast } from '@laffa/ui/components/toaster'
import { fakeBrowser, KEY, LAPTOP, resetBrowser as resetPush } from '@laffa/web-core/push/fake-browser'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootstrapOf, choosePlace, customer, deviceOf, heading, live, network, NOW, openPage, press, quote, refuse, type Reply,
  type Request, resetBrowser, storeAnswers, storeId, stubBrowser, written,
} from '../../test-kit'
import { cartActions, currentCart } from '../cart/cart-store'
import { lastSent, rememberSent } from '../cart/sent-request'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

type Status = 'pending' | 'accepted' | 'driver_assigned' | 'picked_up' | 'delivered' | 'rejected' | 'cancelled' | 'failed'
const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const ID = uuid(1)
/** It is three in the afternoon. */
const at = (time: string) => `2026-12-24T${time}:00+02:00`

const item = (id: number, name: string, more: object = {}) => ({
  id, product_id: name.toLowerCase(), name, name_en: null, pieces: 1, grams: null, unit_original_cents: 10_000, unit_price_cents: 10_000, options: [],
  line_total_cents: 10_000, position: id, ...more,
})
const pay = (cash: number, coupon = 0, wallet = 0) => ({ cash_due_cents: cash, coupon_id: coupon ? 1 : null, coupon_discount_cents: coupon, wallet_cents: wallet })
const WAY: Status[] = ['pending', 'accepted', 'driver_assigned', 'picked_up', 'delivered']
const TIMES = ['14:14', '14:50', '14:52', '14:55', '14:58']
const past = (...statuses: Status[]) =>
  statuses.map((to_status, index) => ({ id: index, to_status, created_at: at(TIMES[index] ?? '14:59'), actor_id: index === 0 ? 'user-1' : 'other' }))
/** An order as the data API sends it, on its usual way to this status. */
const order = (status: Status, more: object = {}) => {
  const way = WAY.includes(status) ? WAY.slice(0, WAY.indexOf(status) + 1) : (['pending', status] as Status[])
  const hasDriver = ['driver_assigned', 'picked_up', 'delivered'].includes(status)
  return {
    id: ID, number: 1042, status, store_id: storeId(1), store_name: 'مشويات', store_name_en: 'Grills', center_id: 7, created_at: at('14:14'),
    store: { logo_path: null, section: { color: 'yellow', icon: 'utensils' } }, payment: pay(11_500), items: [item(1, 'Chicken')],
    customer_id: 'user-1', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', items_original_cents: 12_000, items_discount_cents: 2000,
    offer_discount_cents: 0, delivery_fee_cents: 1500, delivery_minutes: 10, prep_minutes: way.length > 1 ? 20 : null,
    accepted_at: way.includes('accepted') ? at('14:50') : null, driver_name: hasDriver ? 'أحمد' : null, driver_phone: hasDriver ? '+201000000002' : null,
    note: null, status_reason: null, failure: null, contact: { address_label: 'البيت', street: 'Army street 14', landmark: 'the pharmacy', floor: null },
    history: past(...way), complaints: [], ...more,
  }
}
/** What the database has now. */
let rows: ReturnType<typeof order>[]
const answerOrders = ({ query }: Request): Reply => ({
  body: query.id ? rows.filter(({ id }) => query.id === `eq.${id}`) : rows.filter(({ status }) => query.status?.includes(status)),
})
const open = (id = ID) => openPage(`/orders/${id}`)
const steps = () => within(screen.getByRole('list', { name: 'Order' })).getAllByRole('listitem').map((step) => step.textContent)
const reads = () => network.requests.filter(({ path }) => path === 'orders').length

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  rows = []
  resetBrowser({ ...storeAnswers(), orders: answerOrders })
  cartActions.clear()
  cartActions.keepCart()
  choosePlace(7, 3)
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  act(() => void toast.dismiss())
  cleanup()
  vi.useRealTimers()
})

describe('the offer to be told', () => {
  beforeAll(() => vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY))
  afterAll(() => vi.stubEnv('VITE_PUSH_PUBLIC_KEY', ''))
  afterEach(resetPush)
  const QUESTION = 'Want to know when the store replies?'
  const card = () => screen.queryByRole('group', { name: QUESTION })

  it('comes with an order that the store has not answered, and goes once it is on', async () => {
    fakeBrowser()
    rows = [order('pending')]
    await open()
    await screen.findByText('Get a notification when your order is accepted, on the way, and delivered.')
    await press('Turn on notifications')
    await screen.findByText('Notifications are on for this device.')
    expect(card()).toBeNull()
  })

  it.each(['accepted', 'delivered', 'cancelled', 'rejected'] as const)('does not come with one that is %s: the store has replied', async (status) => {
    fakeBrowser()
    rows = [order(status)]
    await open()
    await heading('Order #1042', 1)
    await act(async () => {})
    expect(card()).toBeNull()
  })

  it('is not repeated on the next order after "not now"', async () => {
    fakeBrowser()
    rows = [order('pending'), order('pending', { id: uuid(2), number: 1043 })]
    await open()
    await press('Not now')
    cleanup()
    await open(uuid(2))
    await heading('Waiting for the store to accept')
    await act(async () => {})
    expect(card()).toBeNull()
  })

  it('tells somebody at a laptop to leave the browser open', async () => {
    fakeBrowser({ userAgent: LAPTOP })
    rows = [order('pending')]
    await open()
    await screen.findByText('Get a notification when your order is accepted, on the way, and delivered. Keep the browser open, even minimized.')
  })
})

describe('following an order', () => {
  it('waits for the store', async () => {
    rows = [order('pending')]
    await open()
    await heading('Waiting for the store to accept')
    expect(screen.getByRole('heading', { name: 'Order #1042', level: 1 })).toBeTruthy()
    expect(screen.getByText('Updates live')).toBeTruthy()
    expect(screen.getByText(/You’ll pay the courier/).textContent).toMatch(/EGP\s115 cash/)
    expect(steps()).toEqual(['Sent to the store2:14 PM', 'The store is preparing it', 'Courier heading to the store', 'Picked up, coming to you', 'Delivered'])
    expect(screen.queryByText('Estimated time')).toBeNull()
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeTruthy()
  })

  it('never promises more time than the store did', async () => {
    // The clock of the page is up to a minute old, and the one of a phone may be wrong by much more.
    rows = [order('accepted', { accepted_at: at('15:40') })]
    await open()
    expect(await screen.findByText('Ready in about 20 minutes')).toBeTruthy()
  })

  it('counts the time to be ready, and never below it', async () => {
    rows = [order('accepted')]
    await open()
    await heading('The store is preparing your order')
    // Accepted ten minutes ago, for twenty.
    expect(screen.getByText('Ready in about 10 minutes')).toBeTruthy()
    expect(screen.getByText('Estimated time').parentElement?.textContent).toBe('Estimated time10 min')
    expect(steps()[1]).toBe('The store is preparing it2:50 PM · ready in about 20 min')
    expect(screen.queryByRole('button', { name: 'Cancel order' })).toBeNull()

    cleanup()
    rows = [order('accepted', { accepted_at: at('14:35') })]
    await open()
    expect(await screen.findByText('Your order should be ready, and we’re waiting for a courier.')).toBeTruthy()
    expect(screen.queryByText('Estimated time')).toBeNull()
  })

  it('has the number of the driver only while they have the order', async () => {
    rows = [order('driver_assigned')]
    await open()
    await heading('The courier is heading to the store')
    expect(screen.getByRole('link', { name: 'Call the courier' }).getAttribute('href')).toBe('tel:+201000000002')
    expect(steps()[2]).toBe('Courier heading to the storeأحمد · 2:52 PM')

    cleanup()
    rows = [order('picked_up')]
    await open()
    await heading('The courier is on the way')
    expect(screen.getByRole('link', { name: 'Call the courier' })).toBeTruthy()
    expect(screen.getByText('Arriving in about 5 minutes')).toBeTruthy()

    cleanup()
    rows = [order('delivered')]
    await open()
    await heading('Your order was delivered')
    expect(screen.queryByRole('link', { name: 'Call the courier' })).toBeNull()
    expect(document.body.innerHTML).not.toContain('+201000000002')
    expect(screen.getByText(/You paid EGP\s115 cash/)).toBeTruthy()
    expect(screen.queryByText('Updates live')).toBeNull()
  })

  it.each([['the area has no time', { delivery_minutes: null }], ['they are late', { delivery_minutes: 3 }]])('promises nothing when %s', async (_, more) => {
    rows = [order('picked_up', more)]
    await open()
    await heading('The courier is on the way')
    expect(screen.queryByText('Estimated time')).toBeNull()
    expect(screen.queryByText(/Arriving/)).toBeNull()
  })

  it('has what was ordered, what it costs, and where it goes', async () => {
    rows = [order('accepted', {
      items: [
        item(1, 'Kofta', { pieces: 2, line_total_cents: 20_000, options: [{ id: 'large', group: 'Size', name: 'Large', name_en: null, price_cents: 0 }] }),
        item(2, 'Tomatoes', { pieces: null, grams: 750 }),
      ],
      offer_discount_cents: 500, note: 'No chilli',
    })]
    await open()
    const button = await screen.findByRole('button', { name: 'Order details and address' })
    const details = within(document.getElementById(button.getAttribute('aria-controls') ?? '') as HTMLElement)
    const [kofta, tomatoes] = details.getAllByRole('listitem').map((one) => one.textContent)
    expect(kofta).toMatch(/2×Kofta.*Large.*EGP\s200/)
    expect(tomatoes).toMatch(/¾ kg.*Tomatoes/)
    const facts = details.getAllByRole('term').map((term) => `${term.textContent}: ${term.nextElementSibling?.textContent}`.replaceAll('\u00A0', ' '))
    expect(facts).toEqual(['Items: EGP 120', 'Item discounts: − EGP 20', 'Order discount: − EGP 5', 'Delivery: EGP 15', 'Total: EGP 115'])
    // The label was saved in Arabic.
    expect(details.getByText('Home').parentElement?.textContent).toBe('Home · El Hamra')
    expect(details.getByText('Army street 14, the pharmacy')).toBeTruthy()
    expect(details.getByText('No chilli')).toBeTruthy()
  })
})

describe('an order that went wrong', () => {
  it('was rejected, with the reason of the store', async () => {
    rows = [order('rejected', { status_reason: 'الفراخ خلصت' })]
    await open()
    await heading('The store couldn’t take your order')
    expect(screen.getByText('“الفراخ خلصت”')).toBeTruthy()
    expect(steps()).toEqual(['Sent to the store2:14 PM', 'The store couldn’t take your order2:50 PM'])
    expect(screen.getByRole('link', { name: 'Order from another store' }).getAttribute('href')).toBe('/')
    expect(screen.queryByText(/You’ll pay/)).toBeNull()
  })

  it('was cancelled by the customer', async () => {
    rows = [order('cancelled', { history: past('pending', 'cancelled').map((one) => ({ ...one, actor_id: 'user-1' })) })]
    await open()
    await heading('Order cancelled')
    expect(screen.getByText('You cancelled the order at 2:50 PM.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Order again' })).toBeTruthy()
  })

  it('was cancelled by an admin', async () => {
    rows = [order('cancelled')]
    await open()
    expect(await screen.findByText('Laffa cancelled the order. Contact support to find out why.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe('tel:19000')
  })

  it.each([
    ['refused', 'The courier arrived, and the order was refused.'], ['absent', 'The courier reached the address and found nobody.'],
    ['no_answer', 'The courier arrived and called you with no answer.'],
  ])('failed: %s', async (failure, text) => {
    rows = [order('failed', { failure })]
    await open()
    await heading('Delivery failed')
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Contact support' })).toBeTruthy()
    expect(screen.queryByText(/You’ll pay|You paid/)).toBeNull()
  })

  it('has no button for support without a number', async () => {
    mocks.getBootstrap.mockResolvedValue({ ...bootstrapOf(customer), supportPhone: null })
    rows = [order('failed', { failure: 'absent' })]
    await open()
    await heading('Delivery failed')
    expect(screen.queryByRole('link', { name: 'Contact support' })).toBeNull()
  })

  it.each([['of somebody else', uuid(9)], ['with a broken id', 'abc']])('is not there: one %s', async (_, id) => {
    rows = [order('pending')]
    await open(id)
    await heading('This order doesn’t exist.')
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'My orders' })).toBeTruthy()
  })

  it('did not load, and is tried again', async () => {
    network.answers.orders = refuse()
    rows = [order('pending')]
    await open()
    await screen.findByRole('alert')
    network.answers.orders = answerOrders
    await press('Try again')
    await heading('Waiting for the store to accept')
  })
})

describe('what Laffa took off', () => {
  it('is in the details', async () => {
    rows = [order('pending', { payment: pay(4500, 4000, 3000) })]
    await open()
    await press('Order details and address')
    expect(screen.getByText('Discount · coupon 40 + wallet 30').parentElement?.textContent).toMatch(/− EGP\s70$/)
    expect(screen.getByText('Total').parentElement?.textContent).toMatch(/EGP\s45$/)
  })

  it.each([
    ['cancelled', pay(4500, 4000, 3000), 'Your wallet balance and coupon are back.'], ['cancelled', pay(8500, 0, 3000), 'Your wallet balance is back.'],
    ['rejected', pay(7500, 4000), 'Your coupon is back.'], ['cancelled', pay(11_500), null],
    // The coupon of an order that nobody took is used.
    ['failed', pay(4500, 4000, 3000), 'Your wallet balance is back.'], ['failed', pay(7500, 4000), null], ['delivered', pay(4500, 4000, 3000), null],
  ] as const)('comes back when the order is %s, or not', async (status, payment, text) => {
    rows = [order(status, { payment, failure: status === 'failed' ? 'absent' : null })]
    await open()
    await heading('Order #1042', 1)
    await screen.findByRole('list', { name: 'Order' })
    expect(screen.queryByText(/(is|are) back\.$/)?.textContent ?? null).toBe(text)
  })

  it('may be all of it, and nobody is told to pay nothing', async () => {
    rows = [order('picked_up', { payment: pay(0, 4000, 7500) })]
    await open()
    expect(await screen.findByText('Nothing to pay')).toBeTruthy()
    expect(screen.queryByText(/You’ll pay the courier/)).toBeNull()
    cleanup()
    rows = [order('delivered', { payment: pay(0, 4000, 7500) })]
    await open()
    expect(await screen.findByText('Paid by your balance and discount')).toBeTruthy()
    expect(screen.queryByText(/You paid|cash to/)).toBeNull()
  })
})

describe('live', () => {
  it('reads again when something changes, and when the connection is back, until it is over', async () => {
    rows = [order('pending')]
    await open()
    await heading('Waiting for the store to accept')
    await waitFor(() => expect(live.channels).toHaveLength(1))

    rows = [order('accepted')]
    act(() => live.channels[0]?.change())
    await heading('The store is preparing your order')

    // Nobody said a word about this one, because the connection was gone.
    rows = [order('picked_up')]
    act(() => live.channels[0]?.status('SUBSCRIBED'))
    await heading('The courier is on the way')

    rows = [order('delivered')]
    act(() => live.channels[0]?.change())
    await heading('Your order was delivered')
    await waitFor(() => expect(live.channels).toHaveLength(0))
  })

  it('ends with the page', async () => {
    rows = [order('pending')]
    await open()
    await waitFor(() => expect(live.channels).toHaveLength(1))
    cleanup()
    expect(live.channels).toHaveLength(0)
  })
})

describe('cancelling', () => {
  const cancel = async () => {
    await press('Cancel order')
    await userEvent.click(await screen.findByRole('button', { name: 'Yes, cancel it' }))
  }

  it('asks first', async () => {
    rows = [order('pending')]
    await open()
    await press('Cancel order')
    await heading('Cancel this order?')
    await press('No, keep it')
    expect(written('rpc/cancel_order')).toHaveLength(0)
    expect(screen.queryByRole('heading', { name: 'Cancel this order?' })).toBeNull()
  })

  it('cancels it', async () => {
    rows = [order('pending')]
    network.answers['rpc/cancel_order'] = () => {
      rows = [order('cancelled', { history: past('pending', 'cancelled').map((one) => ({ ...one, actor_id: 'user-1' })) })]
      return { status: 204 }
    }
    await open()
    await cancel()
    await heading('Order cancelled')
    expect(written('rpc/cancel_order').map(({ body }) => body)).toEqual([{ p_order_id: ID }])
    expect(screen.queryByRole('heading', { name: 'Cancel this order?' })).toBeNull()
  })

  it('says that the store was faster', async () => {
    rows = [order('pending')]
    network.answers['rpc/cancel_order'] = () => {
      rows = [order('accepted')]
      return refuse('order_changed')
    }
    await open()
    await cancel()
    await heading('The store is preparing your order')
    expect(screen.getByRole('alert').textContent).toBe('This order has changed. Check its new status.')
    expect(screen.queryByRole('heading', { name: 'Cancel this order?' })).toBeNull()
    // It is old news once the order goes on.
    rows = [order('driver_assigned')]
    act(() => live.channels[0]?.change())
    await heading('The courier is heading to the store')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays open for another try without a connection', async () => {
    rows = [order('pending')]
    network.answers['rpc/cancel_order'] = { status: 503, body: { message: 'down' } }
    await open()
    await cancel()
    expect((await screen.findByRole('alert')).textContent).toMatch(/internet|connection/i)
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeTruthy()
  })
})

describe('an order whose answer got lost', () => {
  const lost = () => {
    cartActions.add({ id: storeId(1), name: 'مشويات', nameEn: 'Grills', centerId: 7 }, {
      key: 'chicken', productId: 'chicken', optionIds: [], pieces: 1, name: 'Chicken', nameEn: null, optionNames: [], unitCents: 10_000, beforeCents: null,
    })
    const requestId = currentCart()!.requestId
    rememberSent('user-1', { requestId, storeId: storeId(1) })
    rows = [order('pending', { request_id: requestId })]
    return requestId
  }

  it.each([['the list', '/orders'], ['its page', `/orders/${ID}`]])('is settled once its customer sees it in %s', async (_, href) => {
    lost()
    await openPage(href)
    await waitFor(() => expect(currentCart()).toBeNull())
    expect(lastSent('user-1')).toBeNull()
  })

  it('leaves a cart that changed since', async () => {
    lost()
    act(() => cartActions.setAmount('chicken', 3))
    await openPage('/orders')
    await waitFor(() => expect(lastSent('user-1')).toBeNull())
    expect(currentCart()?.lines).toMatchObject([{ pieces: 3 }])
  })

  it('stays in doubt as long as it is not there', async () => {
    const requestId = lost()
    rows = [order('delivered', { request_id: 'another' })]
    await openPage('/orders')
    await screen.findByRole('region', { name: 'Past' })
    expect(lastSent('user-1')?.requestId).toBe(requestId)
    expect(currentCart()).not.toBeNull()
  })
})

describe('my orders', () => {
  it('invites a guest to sign in, and asks nothing', async () => {
    mocks.client.current = deviceOf(null)
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
    await openPage('/orders')
    await heading('Sign in to see your orders')
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login?redirect=%2Forders')
    expect(reads()).toBe(0)
  })

  it('sends a guest with the link of an order to sign in, and back', async () => {
    mocks.client.current = deviceOf(null)
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
    const page = await open()
    expect(page.href()).toBe(`/login?redirect=${encodeURIComponent(`/orders/${ID}`)}`)
  })

  it('is empty at first', async () => {
    await openPage('/orders')
    await heading('No orders yet')
    expect(live.channels).toHaveLength(0)
  })

  const list = async (name: string) => within(await screen.findByRole('region', { name }))

  it('has what is on its way, and what is over', async () => {
    rows = [
      order('picked_up', { items: [item(1, 'Kofta'), item(2, 'Hawawshi', { pieces: 2 }), item(3, 'Tomatoes', { pieces: null, grams: 500 }), item(4, 'Cola')] }),
      order('delivered', { id: uuid(2), number: 1041, created_at: '2026-12-23T12:00:00Z' }),
      order('rejected', { id: uuid(3), number: 1040, created_at: '2026-12-19T12:00:00Z' }),
    ]
    await openPage('/orders')
    const [current] = (await list('Current')).getAllByRole('listitem')
    expect(current?.textContent?.replaceAll('\u00A0', ' ')).toBe('GGrillsOn the wayKofta, Hawawshi ×2, +2Today 2:14 PM · EGP 115')
    expect(within(current as HTMLElement).getByRole('link', { name: /Grills/ }).getAttribute('href')).toBe(`/orders/${ID}`)
    expect(within(current as HTMLElement).queryByRole('button')).toBeNull()

    const [delivered, rejected] = (await list('Past')).getAllByRole('listitem')
    expect(delivered?.textContent).toMatch(/Delivered.*Yesterday/)
    expect(within(delivered as HTMLElement).getByRole('button', { name: /Order again/ })).toBeTruthy()
    expect(rejected?.textContent).toMatch(/Rejected.*Sat 19 Dec/)
    expect(within(rejected as HTMLElement).queryByRole('button')).toBeNull()
  })

  it('moves an order that arrived to the past ones', async () => {
    rows = [order('picked_up')]
    await openPage('/orders')
    await list('Current')
    await waitFor(() => expect(live.channels).toHaveLength(1))
    rows = [order('delivered')]
    act(() => live.channels[0]?.change())
    await list('Past')
    expect(screen.queryByRole('region', { name: 'Current' })).toBeNull()
  })

  it('reads the older ones when they are asked for', async () => {
    rows = Array.from({ length: 21 }, (_, index) => order('delivered', { id: uuid(index + 1), number: 2000 - index, created_at: `2026-11-${30 - index}T12:00:00Z` }))
    network.answers.orders = (request: Request) => {
      const { body } = answerOrders(request) as { body: typeof rows }
      const before = request.query.created_at?.replace('lt.', '') ?? 'z'
      return { body: body.filter(({ created_at }) => created_at < before).slice(0, Number(request.query.limit ?? 99)) }
    }
    await openPage('/orders')
    expect((await list('Past')).getAllByRole('listitem')).toHaveLength(20)
    await press('Load more')
    await waitFor(async () => expect((await list('Past')).getAllByRole('listitem')).toHaveLength(21))
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

describe('ordering again', () => {
  const again = async () => {
    const page = await openPage('/orders')
    await press(/Order again/)
    return page
  }
  const answerQuote = (...problems: (string | null)[]) => {
    network.answers['rpc/quote_cart'] = ({ body }: Request) => ({
      body: quote({
        lines: (body as { p_items: { product_id: string; pieces?: number; grams?: number }[] }).p_items.map((one, index) => ({
          product_id: one.product_id, problem: problems[index] ?? null, needs_prescription: false, name: null, name_en: null, sale_unit: null, pieces: one.pieces ?? null,
          grams: one.grams ?? null, options: [], offer_id: null, unit_original_cents: null, unit_price_cents: null, original_cents: null, total_cents: null,
        })),
      }),
    })
  }

  it('fills the cart with the prices of today', async () => {
    answerQuote()
    rows = [order('delivered', {
      items: [item(1, 'Chicken', { pieces: 2 }), item(2, 'Kofta', { options: [{ id: 'large', group: 'Size', name: 'Large', name_en: null }, { id: 'cheese', group: 'Extras', name: 'Cheese', name_en: null }] }), item(3, 'Tomato', { pieces: null, grams: 750 })],
    })]
    const page = await again()
    await waitFor(() => expect(page.href()).toBe('/cart'))
    expect(currentCart()).toMatchObject({
      storeId: storeId(1), storeName: 'Grills', centerId: 7,
      lines: [
        // 140 with 20 percent off.
        { productId: 'chicken', pieces: 2, unitCents: 11_200, beforeCents: 14_000 },
        { productId: 'kofta', pieces: 1, optionIds: ['large', 'cheese'], optionNames: [{ name: 'Large' }, { name: 'Cheese' }] },
        { productId: 'tomato', grams: 750, unitCents: 3550 },
      ],
    })
  })

  it('marks what is not there any more, and never drops a choice in silence', async () => {
    answerQuote('gone', 'options')
    rows = [order('delivered', { items: [item(1, 'Chicken', { product_id: null }), item(2, 'Cola', { options: [{ group: 'Size', name: 'Large', name_en: null }] })] })]
    const page = await again()
    await waitFor(() => expect(page.href()).toBe('/cart'))
    expect(await screen.findAllByRole('button', { name: 'Remove item' })).toHaveLength(2)
    const nil = '00000000-0000-0000-0000-000000000000'
    expect(written('rpc/quote_order').at(-1)?.body).toMatchObject({ p_items: [{ product_id: nil, option_ids: [] }, { product_id: 'cola', option_ids: [nil] }] })
  })

  it('asks before it takes the place of the cart from another store', async () => {
    cartActions.add({ id: storeId(2), name: 'Koshary', nameEn: null, centerId: 7 }, {
      key: 'k', productId: 'k', optionIds: [], pieces: 1, name: 'Koshary', nameEn: null, optionNames: [], unitCents: 4000, beforeCents: null,
    })
    answerQuote()
    rows = [order('delivered')]
    const page = await again()
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(page.href()).toBe('/orders')
    expect(currentCart()?.storeId).toBe(storeId(2))
    await userEvent.click(dialog.getAllByRole('button')[0] as HTMLElement)
    await waitFor(() => expect(page.href()).toBe('/cart'))
    expect(currentCart()).toMatchObject({ storeId: storeId(1), lines: [{ productId: 'chicken' }] })
  })

  it('is not offered for a store that is not there any more', async () => {
    rows = [order('delivered', { store: null })]
    await openPage('/orders')
    await screen.findByRole('link', { name: /Grills/ })
    expect(screen.queryByRole('button', { name: /Order again/ })).toBeNull()
    cleanup()
    rows = [order('cancelled', { store: null })]
    await open()
    await heading('Order cancelled')
    expect(screen.queryByRole('button', { name: 'Order again' })).toBeNull()
    expect(screen.getAllByText('Grills').length).toBeGreaterThan(0)
  })

  it('says why it did not work, and leaves the cart alone', async () => {
    rows = [order('delivered')]
    network.answers.stores = refuse()
    const page = await again()
    expect(await screen.findByText(/went wrong/i)).toBeTruthy()
    expect(page.href()).toBe('/orders')
    expect(currentCart()).toBeNull()
  })
})

