// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { toast } from '@laffa/ui/components/toaster'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, EVENING, heading, network, NOW, openPage, press, quote, refuse, type Reply, type Request,
  resetBrowser, storeAnswers, storeId, stubBrowser, written,
} from '../../test-kit'
import { cartActions, currentCart } from './cart-store'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const priced = (product_id: string, more: object = {}) => ({
  product_id, problem: null, name: product_id, name_en: null, sale_unit: 'piece', pieces: 1, grams: null, options: [], offer_id: null,
  unit_original_cents: 10_000, unit_price_cents: 10_000, original_cents: 10_000, total_cents: 10_000, ...more,
})
/** Items for 100 pounds, and what each area costs. */
const FEES: Record<number, number> = { 3: 1500, 4: 2000 }
const answerQuote = (more: object = {}) => {
  network.answers['rpc/quote_cart'] = ({ body }: Request) => {
    const fee = FEES[(body as { p_zone_id?: number }).p_zone_id ?? 0] ?? null
    return { body: quote({ lines: [priced('kofta')], delivery_fee_cents: fee, total_cents: 10_000 + (fee ?? 0), ...more }) }
  }
}
const SENT = {
  number: 1042, store_name: 'مشويات', store_name_en: 'Grills', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra',
  contact: { address_label: 'Home' }, payment: { cash_due_cents: 11_500 },
}
/** Orders that a request made, by its number. */
let made: Record<string, string>
let madeStatus: string
let rows: object[]

const orders = () => written('rpc/place_order').map(({ body }) => body as Record<string, unknown>)
const saves = () => written('customer_addresses')
const street = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Street and building no.' })
const placeButton = (price: number) => screen.findByRole('button', { name: new RegExp(`Place order · EGP\\s${price}$`) })
const place = async (price = 115) => {
  const button = await placeButton(price)
  await waitFor(() => expect(button.matches(':disabled, [aria-disabled="true"]')).toBe(false))
  await userEvent.click(button)
}
const signIn = (more: object = {}) => {
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf({ ...customer, ...more }))
}

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  made = {}
  madeStatus = 'pending'
  rows = [address('home', 'Home')]
  resetBrowser({
    ...storeAnswers(),
    customer_addresses: ({ method, body }: Request) => {
      if (method === 'GET') return { body: rows }
      const saved = address('saved', 'Home', body as object)
      rows = [saved, ...rows]
      return { body: saved }
    },
    'rpc/place_order': { body: 'order-1' },
    orders: ({ query }: Request) => {
      if (!query.request_id) return { body: [SENT] }
      const id = made[query.request_id.replace('eq.', '')]
      return { body: id ? [{ id, status: madeStatus }] : [] }
    },
  })
  answerQuote()
  cartActions.clear()
  cartActions.add({ id: storeId(1), name: 'مشويات', nameEn: 'Grills', centerId: 7 }, {
    key: 'kofta', productId: 'kofta', optionIds: [], pieces: 1, name: 'Kofta', nameEn: null, optionNames: [], unitCents: 10_000, beforeCents: null,
  })
  choosePlace(7, 3)
  signIn()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('a guest', () => {
  beforeEach(() => {
    mocks.client.current = deviceOf(null)
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
  })

  it('sees all of it, and signs in to order', async () => {
    const page = await openPage('/cart')
    await heading('Deliver to')
    expect(screen.getByRole('textbox', { name: /Note for the store/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Cash on delivery/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'Area' })).toBeTruthy()
    expect(screen.getByText('Sign in with your mobile number and come back to this same cart.')).toBeTruthy()
    await userEvent.click(screen.getByRole('link', { name: 'Sign in to order' }))
    await waitFor(() => expect(page.href()).toBe('/login?redirect=%2Fcart'))
  })

  it('finds everything as it was, also when the page was loaded again meanwhile', async () => {
    await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Street and building no.' }), 'Army street 14')
    await userEvent.type(screen.getByRole('textbox', { name: /Note for the store/ }), 'No chilli')
    await userEvent.click(screen.getByRole('link', { name: 'Sign in to order' }))
    cleanup()

    rows = []
    signIn()
    await openPage('/cart')
    expect(await screen.findByText('Hi Sara! Your cart is just as you left it.')).toBeTruthy()
    expect(street().value).toBe('Army street 14')
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: /Note for the store/ }).value).toBe('No chilli')
    // The number they signed in with.
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Mobile number' }).value).toBe('10 1234 5678')
    // The notifications outlive a page.
    act(() => void toast.dismiss())
    await waitFor(() => expect(screen.queryByText(/just as you left it/)).toBeNull())
    cleanup()
    await openPage('/cart')
    await heading('Deliver to')
    expect(screen.queryByText(/just as you left it/)).toBeNull()
  })

  it.each([
    ['is not finished', { status: 'incomplete' }, '/login?redirect=%2Fcart&step=profile'],
    ['is suspended', { status: 'suspended' }, '/suspended'],
    ['is of a partner', { role: 'merchant' }, '/wrong-app'],
  ])('is also who has an account that %s', async (_, more, href) => {
    signIn(more)
    const page = await openPage('/cart')
    await userEvent.click(await screen.findByRole('link', { name: 'Sign in to order' }))
    await waitFor(() => expect(page.href()).toBe(href))
    // Nobody asked for their addresses.
    expect(network.requests.some(({ path }) => path === 'customer_addresses')).toBe(false)
  })

  it('leaves no address behind for the next one', async () => {
    signIn()
    rows = []
    await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Street and building no.' }), 'Army street 14')
    expect(sessionStorage.getItem('laffa-address')).toContain('Army street 14')
    cleanup()
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
    await openPage('/')
    await waitFor(() => expect(sessionStorage.getItem('laffa-address')).toBeNull())
  })
})

describe('another tab', () => {
  /** What a tab does when somebody else signed in or out in another one. */
  async function become(page: Awaited<ReturnType<typeof openPage>>, userId: string | null) {
    const { queryClient } = page.router.options.context
    const { forgetProfile, refreshBootstrap } = await import('@laffa/web-core/lib/bootstrap-client')
    mocks.client.current = deviceOf(userId)
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(userId ? { ...customer, id: userId, fullName: 'Mona', phone: '+201199999999' } : null))
    await act(async () => {
      forgetProfile(queryClient, userId !== null)
      await page.router.invalidate()
      await refreshBootstrap(queryClient)
      await page.router.invalidate()
    })
  }
  const phone = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Mobile number' })

  it('signs out, and takes the typed address along', async () => {
    rows = []
    const page = await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Street and building no.' }), 'Secret street 14')
    await become(page, null)
    await waitFor(() => expect(street().value).toBe(''))
    expect(phone().value).toBe('')
    await become(page, 'user-2')
    await waitFor(() => expect(phone().value).toBe('11 9999 9999'))
    expect(street().value).toBe('')
  })

  it('signs in, and the guest goes on where they were', async () => {
    rows = []
    mocks.client.current = deviceOf(null)
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
    const page = await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Street and building no.' }), 'Army street 14')
    await become(page, 'user-2')
    await waitFor(() => expect(phone().value).toBe('11 9999 9999'))
    expect(street().value).toBe('Army street 14')
  })

  it('signs out, and the order that was just sent is nobody else’s business', async () => {
    const page = await openPage('/cart')
    await place()
    await screen.findByText('#1042')
    await become(page, null)
    await waitFor(() => expect(screen.queryByText('#1042')).toBeNull())
  })
})

describe('where it goes', () => {
  it('is the address that changed last, out of those of this town', async () => {
    rows = [
      address('far', 'Far', { zone: { id: 9, name_ar: 'Far', name_en: 'Far', center_id: 8 } }), address('closed', 'Closed', { zone: null }),
      address('home', 'Home'), address('work', 'Work', { zone_id: 4, zone: { id: 4, name_ar: 'x', name_en: 'El Gomhoreya', center_id: 7 } }),
    ]
    await openPage('/cart')
    expect((await screen.findByRole('radio', { name: 'Home' })).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole<HTMLButtonElement>('radio', { name: 'Far' }).disabled).toBe(true)
    expect(screen.getByText('This address is in another town')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('radio', { name: 'Closed' }).disabled).toBe(true)
    expect(screen.getByText('This area isn’t available now')).toBeTruthy()
    await place()
    await waitFor(() => expect(orders()).toMatchObject([{ p_address_id: 'home', p_total_cents: 11_500 }]))
  })

  it('decides what the delivery costs, before anybody can order', async () => {
    rows = [address('home', 'Home'), address('work', 'Work', { zone_id: 4, zone: { id: 4, name_ar: 'x', name_en: 'El Gomhoreya', center_id: 7 } })]
    await openPage('/cart')
    await placeButton(115)
    const answer = network.answers['rpc/quote_cart'] as (request: Request) => Reply
    let go = () => {}
    network.answers['rpc/quote_cart'] = (request) => new Promise((resolve) => (go = () => resolve(answer(request))))
    await userEvent.click(screen.getByRole('radio', { name: 'Work' }))
    expect(screen.getByRole('button', { name: /Place order/ }).matches(':disabled, [aria-disabled="true"]')).toBe(true)
    await act(async () => go())
    await place(120)
    await waitFor(() => expect(orders()).toMatchObject([{ p_address_id: 'work', p_total_cents: 12_000 }]))
    expect(screen.queryByText('Delivery · El Hamra')).toBeNull()
  })

  const lookAgain = () => act(async () => void window.dispatchEvent(new Event('visibilitychange')))

  it('never changes by itself', async () => {
    const work = address('work', 'Work')
    rows = [address('home', 'Home'), work]
    await openPage('/cart')
    await placeButton(115)
    // Another tab changed the other one, which comes first then.
    rows = [work, address('home', 'Home')]
    await lookAgain()
    await waitFor(() => expect(screen.getAllByRole('radio').map((one) => one.getAttribute('aria-label')).slice(0, 2)).toEqual(['Work', 'Home']))
    expect(screen.getByRole('radio', { name: 'Home' }).getAttribute('aria-checked')).toBe('true')

    // Now the area of the chosen one closes.
    rows = [work, address('home', 'Home', { zone: null })]
    await lookAgain()
    expect(await screen.findByText('Choose from the list.')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Work' }).getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByRole('textbox', { name: 'Street and building no.' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Place order/ })?.matches(':disabled') ?? true).toBe(true)
    await userEvent.click(screen.getByRole('radio', { name: 'Work' }))
    await place()
    await waitFor(() => expect(orders()).toMatchObject([{ p_address_id: 'work' }]))
  })

  it('may be new, and is saved once also when the order fails', async () => {
    rows = []
    network.answers['rpc/place_order'] = refuse('too_many_requests')
    await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Street and building no.' }), 'Army street 14')
    await place()
    expect((await screen.findByRole('alert')).textContent).toContain('Too many tries.')
    expect(saves()).toMatchObject([{ method: 'POST', body: { street: 'Army street 14', zone_id: 3 } }])
    expect(orders()).toMatchObject([{ p_address_id: 'saved' }])
    // After a reload it would be typed, and saved, once more.
    expect(sessionStorage.getItem('laffa-address')).toBeNull()
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await place()
    await heading('Your order reached the store!')
    expect(saves()).toHaveLength(1)
    expect(sessionStorage.getItem('laffa-address')).toBeNull()
  })

  it('has to be complete', async () => {
    rows = []
    choosePlace(7)
    await openPage('/cart')
    await press('Choose your area')
    expect(await screen.findByText('Choose an area from the list.')).toBeTruthy()
    expect(screen.getByText('Enter the street and building, up to 200 letters.')).toBeTruthy()
    expect(saves()).toEqual([])
    expect(orders()).toEqual([])
  })

  it('may be new beside the others', async () => {
    await openPage('/cart')
    await press('New address')
    expect(screen.getByRole('radio', { name: 'Work' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.type(street(), 'Nile street 2')
    await userEvent.click(screen.getByRole('button', { name: 'Area' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Gomhoreya/ }))
    await place(120)
    await waitFor(() => expect(orders()).toMatchObject([{ p_address_id: 'saved', p_total_cents: 12_000 }]))
  })

  it('says that the addresses did not load', async () => {
    const answer = network.answers.customer_addresses!
    network.answers.customer_addresses = refuse()
    await openPage('/cart')
    await screen.findByText('We couldn’t load this.')
    network.answers.customer_addresses = answer
    await press('Try again')
    expect(await screen.findByRole('radio', { name: 'Home' })).toBeTruthy()
  })
})

describe('the order', () => {
  it('is sent as it was seen, and empties the cart', async () => {
    await openPage('/cart')
    await userEvent.type(await screen.findByRole('textbox', { name: /Note for the store/ }), 'No chilli')
    const requestId = currentCart()?.requestId
    await place()
    await heading('Your order reached the store!', 1)
    expect(screen.getByRole('link', { name: 'Track your order' }).getAttribute('href')).toBe('/orders/order-1')
    expect(orders()).toEqual([
      {
        p_request_id: requestId, p_store_id: storeId(1), p_items: [{ product_id: 'kofta', option_ids: [], pieces: 1 }], p_address_id: 'home',
        p_note: 'No chilli', p_total_cents: 11_500,
      },
    ])
    expect(currentCart()).toBeNull()
    expect(await screen.findByText('#1042')).toBeTruthy()
    expect(screen.getByText('Home').closest('dd')?.textContent).toBe('Home · El Hamra')
    expect(screen.getByText(/You’ll pay EGP\s115 cash to the courier/)).toBeTruthy()
    expect(screen.getByText(/^Grills will confirm it now/)).toBeTruthy()
  })

  it('is sent once, however often the button is pressed', async () => {
    let answer: (reply: Reply) => void = () => {}
    network.answers['rpc/place_order'] = () => new Promise((resolve) => (answer = resolve))
    await openPage('/cart')
    const button = await placeButton(115)
    await waitFor(() => expect(button.matches(':disabled, [aria-disabled="true"]')).toBe(false))
    await act(async () => {
      button.click()
      button.click()
    })
    await waitFor(() => expect(orders()).toHaveLength(1))
    await userEvent.click(button)
    await act(async () => answer({ body: 'order-1' }))
    await heading('Your order reached the store!')
    expect(orders()).toHaveLength(1)
  })

  it('keeps its number when the answer got lost', async () => {
    network.answers['rpc/place_order'] = { status: 503, body: {} }
    await openPage('/cart')
    await place()
    expect(await screen.findByText('We’re not sure your order got through. Press again, it won’t be sent twice.')).toBeTruthy()
    expect(currentCart()?.lines).toHaveLength(1)
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await place()
    await heading('Your order reached the store!')
    expect(orders()[1]?.p_request_id).toBe(orders()[0]?.p_request_id)
  })

  it('is found when the answer got lost, and the cart changed and the page was loaded again since', async () => {
    network.answers['rpc/place_order'] = { status: 503, body: {} }
    await openPage('/cart')
    await place()
    await screen.findByText(/We’re not sure/)
    made[String(orders()[0]?.p_request_id)] = 'order-0'
    cleanup()
    await openPage('/cart')
    await press('More Kofta')
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await place()
    await heading('Your order reached the store!')
    expect(orders()).toHaveLength(1)
    expect(network.requests.at(-1)?.query.id).toBe('eq.order-0')
    expect(currentCart()).toBeNull()
  })

  // The customer saw the order in their list meanwhile, or never looked. Either way this is another one.
  it.each([
    ['is from another store', 0, 'pending', 2], ['comes much later', 40, 'accepted', 1], ['comes after the first one is over', 5, 'rejected', 1],
  ])('is a new one when the last answer got lost, and this cart %s', async (_, minutes, status, store) => {
    network.answers['rpc/place_order'] = { status: 503, body: {} }
    await openPage('/cart')
    await place()
    await screen.findByText(/We’re not sure/)
    made[String(orders()[0]?.p_request_id)] = 'order-0'
    madeStatus = status
    cleanup()
    vi.setSystemTime(NOW + minutes * 60_000)
    cartActions.clear()
    cartActions.add({ id: storeId(store), name: 'x', nameEn: null, centerId: 7 }, {
      key: 'chicken', productId: 'chicken', optionIds: [], pieces: 1, name: 'Chicken', nameEn: null, optionNames: [], unitCents: 10_000, beforeCents: null,
    })
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await openPage('/cart')
    await place()
    await heading('Your order reached the store!')
    expect(screen.getByRole('link', { name: 'Track your order' }).getAttribute('href')).toBe('/orders/order-1')
    expect(orders()[1]).toMatchObject({ p_items: [{ product_id: 'chicken' }] })
  })

  it('gets another number when the first one was called off', async () => {
    network.answers['rpc/place_order'] = { status: 503, body: {} }
    await openPage('/cart')
    await place()
    await screen.findByText(/We’re not sure/)
    made[String(orders()[0]?.p_request_id)] = 'order-0'
    madeStatus = 'cancelled'
    network.answers['rpc/place_order'] = refuse('too_many_requests')
    await place()
    // What went wrong with the new one is still said.
    expect(await screen.findByText(/Too many tries/)).toBeTruthy()
    expect(orders()).toHaveLength(2)
    expect(orders()[1]?.p_request_id).not.toBe(orders()[0]?.p_request_id)
  })

  it('keeps what came into the cart while it was sent', async () => {
    let answer: (reply: Reply) => void = () => {}
    network.answers['rpc/place_order'] = () => new Promise((resolve) => (answer = resolve))
    await openPage('/cart')
    await place()
    await waitFor(() => expect(orders()).toHaveLength(1))
    act(() => void cartActions.add({ id: storeId(1), name: 'مشويات', nameEn: 'Grills', centerId: 7 }, {
      key: 'cola', productId: 'cola', optionIds: [], pieces: 1, name: 'Cola', nameEn: null, optionNames: [], unitCents: 2000, beforeCents: null,
    }))
    await act(async () => answer({ body: 'order-1' }))
    await heading('Your order reached the store!')
    expect(currentCart()?.lines.map(({ productId }) => productId)).toEqual(['cola'])
  })

  it('asks before it takes another price', async () => {
    network.answers['rpc/place_order'] = refuse('price_changed')
    await openPage('/cart')
    await placeButton(115)
    answerQuote({ items_total_cents: 12_500, total_cents: 14_000 })
    await place()
    const dialog = await screen.findByRole('alertdialog', { name: 'The price changed' })
    expect(dialog.textContent).toMatch(/now EGP\s140 instead of EGP\s115/)
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await userEvent.click(within(dialog).getByRole('button', { name: /Confirm EGP\s140/ }))
    await heading('Your order reached the store!')
    expect(orders().map(({ p_total_cents }) => p_total_cents)).toEqual([11_500, 14_000])
  })

  it('goes back to the cart when the new price is too much', async () => {
    network.answers['rpc/place_order'] = refuse('price_changed')
    await openPage('/cart')
    await placeButton(115)
    answerQuote({ items_total_cents: 12_500, total_cents: 14_000 })
    await place()
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Back to cart' }))
    expect(await placeButton(140)).toBeTruthy()
    expect(orders()).toHaveLength(1)
  })

  it('waits for a store that just closed', async () => {
    network.answers['rpc/place_order'] = refuse('store_closed')
    await openPage('/cart')
    await placeButton(115)
    network.answers.stores = storeAnswers({ hours: EVENING }).stores
    answerQuote({ state: 'closed' })
    await place()
    const dialog = await screen.findByRole('alertdialog', { name: 'The store just closed' })
    expect(dialog.textContent).toContain('Grills closed. Your cart is saved, and you can order when it opens 5 PM.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'OK' }))
    await waitFor(async () => expect((await placeButton(115)).matches(':disabled')).toBe(true))
    expect(currentCart()?.lines).toHaveLength(1)
  })

  it('marks what changed in the menu', async () => {
    network.answers['rpc/place_order'] = refuse('cart_changed')
    await openPage('/cart')
    await placeButton(115)
    answerQuote({ lines: [priced('kofta', { problem: 'sold_out', total_cents: null, original_cents: null })] })
    await place()
    expect((await screen.findByRole('alert')).textContent).toContain('An item in your cart changed. Check your cart.')
    expect(await screen.findByText('Kofta sold out. Remove it to continue.')).toBeTruthy()
    expect((await placeButton(115)).matches(':disabled')).toBe(true)
  })

  it('waits while three others wait', async () => {
    network.answers['rpc/place_order'] = refuse('too_many_pending_orders')
    await openPage('/cart')
    await place()
    expect(await screen.findByText('Wait for an answer or cancel one, then go on. Your cart is saved.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open my orders' }).getAttribute('href')).toBe('/orders')
    // A store may have answered meanwhile. Only the database knows.
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await place()
    await heading('Your order reached the store!')
  })

  it.each([
    ['is too small', { is_below_min: true, min_order_cents: 15_000 }, /^EGP\s50 more to go$/],
    ['is too big', { is_over_max: true }, /^Place order · EGP\s115$/],
    ['is of a store that is closed', { state: 'closed' }, /^Place order · EGP\s115$/],
  ])('cannot be sent while it %s', async (_, more, name) => {
    answerQuote(more)
    await openPage('/cart')
    expect((await screen.findByRole('button', { name })).matches(':disabled')).toBe(true)
  })

  it('cannot be sent from another town', async () => {
    choosePlace(8)
    await openPage('/cart')
    await screen.findByText('This store is in El Qusiya')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Loading' })).toBeNull())
    expect(screen.queryByRole('button', { name: /Place order/ })?.matches(':disabled') ?? true).toBe(true)
  })
})
