// @vitest-environment jsdom
import { forgetMessages } from '@laffa/web-core/lib/use-chat'
import { fakeBrowser, KEY, resetBrowser as resetPush } from '@laffa/web-core/push/fake-browser'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, EVENING, heading, live, network, NOW, openPage, press, quote, refuse, type Request, resetBrowser, store,
  storeId, stubBrowser, written,
} from '../../test-kit'
import { cartActions, currentDiscount } from '../cart/cart-store'

// A prescription that was sent, up to the order it becomes. orders.test.tsx has the order itself.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const ID = '00000000-0000-4000-a000-000000000001'
const at = (time: string) => `2026-12-24T${time}:00+02:00`
const QUOTE = { status: 'quoted', waiting_since: null, closes_at: at('16:20'), quoted_at: at('14:20'), expires_at: at('16:20'), prep_minutes: 20, pharmacist_note: 'Ask your doctor' }
const ITEMS = [
  { id: 1, name: 'Augmentin 1g', pieces: 1, unit_price_cents: 18_500, position: 1 }, { id: 2, name: 'Panadol', pieces: 2, unit_price_cents: 4800, position: 2 },
  { id: 3, name: 'Brufen 400', pieces: 1, unit_price_cents: null, position: 3 },
]
const request = (more: object = {}) => ({
  id: ID, number: 1042, status: 'pending', zone_name_ar: 'أ', zone_name_en: 'El Hamra', created_at: at('14:14'), quoted_at: null as string | null, expires_at: null as string | null, closed_at: null as string | null,
  prep_minutes: null as number | null, customer_note: 'One box', pharmacist_note: null, status_reason: null, items: [] as object[], store_id: storeId(1), store_name: 'Mona', store_name_en: null,
  address_id: 'home' as string | null, zone_id: 3, store: { logo_path: null, center_id: 7, section: { color: 'teal', icon: 'pill' } },
  images: [{ image_path: 'prescription/1.webp', position: 1 }], waiting_since: at('14:14') as string | null, closes_at: null as string | null, customer_unread: 0,
  delivery_fee_cents: 1500, messages: [] as object[], past: [] as object[], blocked: [], order: null as object | null, ...more,
})
const quoted = (more: object = {}) => request({ ...QUOTE, items: ITEMS, ...more })
const order = (status: string, more: object = {}) => ({
  id: ID, request_id: null, number: 1042, status, store_id: storeId(1), store_name: 'Mona', store_name_en: null, center_id: 7, created_at: at('14:31'),
  store: { logo_path: null, section: { color: 'teal', icon: 'pill' } }, payment: { cash_due_cents: 29_600, coupon_id: null, coupon_discount_cents: 0, wallet_cents: 0 },
  items: [{ id: 1, product_id: null, name: 'Augmentin 1g', name_en: null, pieces: 1, grams: null, unit_original_cents: 18_500, unit_price_cents: 18_500, options: [], line_total_cents: 18_500, position: 1 }],
  customer_id: 'user-1', zone_name_ar: 'أ', zone_name_en: 'El Hamra', items_original_cents: 28_100, items_discount_cents: 0, offer_discount_cents: 0, delivery_fee_cents: 1500,
  delivery_minutes: 10, prep_minutes: 20, accepted_at: at('14:55'), driver_name: null, driver_phone: null, note: null, status_reason: null, failure: null,
  contact: { address_label: 'Home', street: 'Army street 14', landmark: null, floor: null },
  history: [{ id: 1, to_status: 'pending', created_at: at('14:31'), actor_id: 'user-1' }, { id: 2, to_status: 'accepted', created_at: at('14:31'), actor_id: 'user-1' }], complaints: [],
  prescription: { created_at: at('14:14'), quoted_at: at('14:20'), closed_at: at('14:31'), customer_note: 'One box', customer_unread: 0 }, ...more,
})

/** What the database has now. */
let db: { request: ReturnType<typeof request>; order: ReturnType<typeof order> | null }
const HOME_FEE = 1500
const price = ({ body }: Request) => {
  const { p_use_wallet, p_coupon_code, p_address_id } = body as { p_use_wallet: boolean; p_coupon_code?: string; p_address_id: string }
  const fee = p_address_id === 'home' ? HOME_FEE : 2500
  const coupon = p_coupon_code ? { code: p_coupon_code, problem: null, discount_cents: 1000, min_order_cents: 0, missing_cents: 0 } : null
  const wallet = p_use_wallet ? 3000 : 0
  const items = db.request.quoted_at === at('14:40') ? 15_000 : 28_100
  const total = items + fee
  return {
    body: {
      ...quote({ items_original_cents: items, items_total_cents: items, delivery_fee_cents: fee, total_cents: total }), coupon, wallet_balance_cents: 3000, wallet_cents: wallet,
      cash_due_cents: total - wallet - (coupon ? 1000 : 0), quoted_at: db.request.quoted_at,
    },
  }
}
const open = (view?: string) => openPage(`/orders/${ID}${view ? `?view=${view}` : ''}`)
const message = (id: string, author: 'customer' | 'pharmacy', body: string | null, time: string, more: object = {}) => ({ id, author, body, photo_path: null, created_at: at(time), ...more })
const chat = () => screen.findByRole('log', { name: 'Chat' })
const plain = (text: string | null | undefined) => text?.replaceAll('\u00A0', ' ').replaceAll(/[\u2068\u2069]/g, '')
const seenText = (one: Element) => {
  const copy = one.cloneNode(true) as Element
  // The name is for those who do not see on which side it stands.
  copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove())
  return copy.textContent
}
const lines = async () => within(await chat()).getAllByRole('listitem').filter((one) => one.parentElement?.parentElement?.getAttribute('role') === 'log').map((one) => plain(seenText(one)))
const quoteCard = async () => within(await screen.findByRole('region', { name: 'Price quote' }))
/** A wide screen has everything at once. A phone has two tabs, and a sheet to confirm. */
const screenSize = { isWide: true }
const steps = () => within(screen.getByRole('list', { name: 'Order' })).getAllByRole('listitem').map((step) => step.textContent)
const sent = (name: string) => written(`rpc/${name}`).map(({ body }) => body)
/** The database changes, and says so. */
const change = async (next: object) => {
  Object.assign(db, next)
  await act(async () => live.channels.at(-1)?.change())
}
const again = () => new URL(screen.getByRole('link', { name: /^Send it/ }).getAttribute('href')!, 'https://laffa.test')

beforeAll(() => {
  stubBrowser()
  window.matchMedia = ((query: string) => ({ matches: screenSize.isWide && query.includes('64rem'), media: query, addEventListener() {}, removeEventListener() {} })) as never
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  screenSize.isWide = true
  db = { request: request(), order: null }
  resetBrowser({
    orders: () => ({ body: db.order ? [db.order] : [] }),
    prescription_requests: () => ({ body: [{ ...db.request, order: db.order && { status: db.order.status, delivery_fee_cents: 1500, history: db.order.history } }] }),
    'rpc/read_prescription_messages': () => {
      db.request.customer_unread = 0
      return { status: 200, body: null }
    },
    stores: { body: [store(1, 'Mona', { section_id: 2 })] },
    customer_addresses: { body: [address('home', 'Home'), address('work', 'Work', { zone_id: 4, zone: { id: 4, name_ar: 'g', name_en: 'El Gomhoreya', center_id: 7 } })] },
    'rpc/price_prescription': price,
    '/functions/v1/signed-media-url': { body: { url: 'https://private.test/rx.webp' } },
  })
  forgetMessages()
  cartActions.belongTo('user-1')
  cartActions.setCoupon(null)
  choosePlace(7, 3)
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('while the pharmacy looks at it', () => {
  it.each([['a laptop', true], ['a phone', false]])('offers to tell them about the answer, on %s, and not any more once it is there', async (_, isWide) => {
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY)
    fakeBrowser()
    screenSize.isWide = isWide
    const card = () => screen.queryAllByRole('group', { name: 'Want to know when the pharmacy replies?' })
    await open()
    await screen.findByText('Get a notification for a reply or a price. It never names a medicine.')
    expect(card()).toHaveLength(1)
    // The field to write in comes with the chat, and stays below it.
    const writing = await screen.findByRole('textbox')
    expect(card()[0]!.compareDocumentPosition(writing) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(isWide ? 0 : Node.DOCUMENT_POSITION_FOLLOWING)
    cleanup()
    db.request = quoted()
    await open()
    await chat()
    await act(async () => {})
    expect(card()).toHaveLength(0)
    resetPush()
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', '')
  })

  it('shows what was sent, and what comes next', async () => {
    await open()
    await heading('The pharmacy is reviewing your prescription', 2)
    await heading('Order #1042', 1)
    expect(screen.getByText('Updates live')).toBeTruthy()
    expect((await screen.findAllByRole('button', { name: 'Enlarge Prescription' }))[0]?.querySelector('img')?.src).toBe('https://private.test/rx.webp')
    expect(await lines()).toEqual(['This is between you and the pharmacy. Laffa can review it if there’s a problem.', 'One box2:14 PM'])
    expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'Pharmacy reviewing your prescription', 'Price quote', 'Pharmacy preparing it', 'Courier on the way', 'Delivered'])
  })

  it('is taken back', async () => {
    network.answers['rpc/cancel_prescription'] = () => {
      db.request = request({ status: 'cancelled', closed_at: at('14:16') })
      return { status: 200, body: null }
    }
    await open()
    await press('Cancel order')
    const dialog = within(await screen.findByRole('alertdialog', { name: 'Cancel this order?' }))
    expect(dialog.getByText('The pharmacy hasn’t sent a price yet, so you pay nothing.')).toBeTruthy()
    await userEvent.click(dialog.getByRole('button', { name: 'Yes, cancel it' }))
    await heading('Order cancelled', 2)
    expect(screen.getByText('You cancelled the order at 2:16 PM.')).toBeTruthy()
    expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'Order cancelled2:16 PM'])
  })

  it('shows the quote if the pharmacy was faster', async () => {
    network.answers['rpc/cancel_prescription'] = () => {
      db.request = quoted()
      return refuse('prescription_changed')
    }
    await open()
    await press('Cancel order')
    await press('Yes, cancel it')
    await heading('The quote is waiting for you', 2)
  })

  it('turns into the quote without a press', async () => {
    await open()
    await heading('The pharmacy is reviewing your prescription', 2)
    await change({ request: quoted() })
    await heading('The quote is waiting for you', 2)
  })
})

describe('the quote', () => {
  beforeEach(() => {
    db.request = quoted()
  })

  it('says what there is, what there is not, and what it costs', async () => {
    await open()
    const card = await quoteCard()
    expect(card.getByText('Valid until 4:20 PM')).toBeTruthy()
    expect(card.getByText('Ready in 20 minutes. Sent 2:20 PM')).toBeTruthy()
    expect(card.getAllByRole('definition').map((one) => plain(one.textContent))).toEqual(['EGP 15', 'EGP 296'])
    const items = card.getAllByRole('listitem').map((item) => plain(item.textContent))
    expect(items).toEqual(['1×Augmentin 1gEGP 185', '2×PanadolEGP 96', '–Not available: Brufen 400'])
    expect(screen.getByText('Ask your doctor')).toBeTruthy()
    expect(await screen.findByRole('button', { name: /^Place order, EGP\s296$/ })).toBeTruthy()
    expect(sent('price_prescription')).toEqual([{ p_id: ID, p_address_id: 'home', p_use_wallet: false }])
  })

  it('is accepted with a coupon and the balance, and the page goes on with the order', async () => {
    network.answers['rpc/accept_prescription_quote'] = () => {
      db.order = order('accepted')
      return { body: ID }
    }
    const { href } = await open()
    await userEvent.click(await screen.findByRole('switch', { name: /Use EGP\s30/ }))
    await screen.findByRole('button', { name: /^Place order, EGP\s266$/ })
    await userEvent.type(screen.getByRole('textbox', { name: 'Coupon' }), 'tenoff')
    await press('Apply')
    await press(/^Place order, EGP\s256$/)
    await heading('The pharmacy is preparing your order', 2)
    expect(sent('accept_prescription_quote')).toEqual([
      { p_id: ID, p_quoted_at: at('14:20'), p_address_id: 'home', p_total_cents: 25_600, p_wallet_cents: 3000, p_coupon_code: 'TENOFF' },
    ])
    expect(href()).toBe(`/orders/${ID}`)
    expect(steps()).toEqual([
      'Sent to the pharmacy2:14 PM', 'The pharmacy sent a quote2:20 PM', 'You accepted the price2:31 PM', 'Pharmacy preparing it2:31 PM · ready in about 20 min',
      'Courier on the way', 'Delivered',
    ])
    // The coupon of the cart is another matter.
    expect(currentDiscount()).toEqual({ couponCode: null, usesWallet: false })
  })

  it('is shown again if the pharmacy corrected it in the meantime', async () => {
    const corrected = quoted({ quoted_at: at('14:40'), items: [{ ...ITEMS[0], unit_price_cents: 15_000 }] })
    network.answers['rpc/accept_prescription_quote'] = () => {
      db.request = corrected
      return refuse('quote_changed')
    }
    await open()
    await press(/^Place order, /)
    expect((await screen.findByRole('alert')).textContent).toBe('The pharmacy changed the quote. Check it again.')
    expect((await quoteCard()).getAllByRole('listitem')).toHaveLength(1)
    network.answers['rpc/accept_prescription_quote'] = { body: ID }
    await press(/^Place order, EGP\s165$/)
    await waitFor(() => expect(sent('accept_prescription_quote').at(-1)).toMatchObject({ p_quoted_at: at('14:40'), p_total_cents: 16_500 }))
  })

  it('is not turned down unseen if it is corrected during the question', async () => {
    await open()
    await press('No, thanks')
    await screen.findByRole('dialog', { name: 'Don’t want this quote?' })
    await change({ request: quoted({ quoted_at: at('14:40') }) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findByRole('alert')).textContent).toBe('The pharmacy changed the quote. Check it again.')
    expect(sent('decline_prescription_quote')).toEqual([])
    await press('No, thanks')
    await press('Close the request')
    await waitFor(() => expect(sent('decline_prescription_quote')).toEqual([{ p_id: ID, p_quoted_at: at('14:40') }]))
  })

  it.each([['zone_not_available', 'the price'], ['address_not_found', 'the price'], ['zone_not_available', 'the answer']])(
    'asks where to when %s comes with %s', async (code, from) => {
      const refuseHome = (one: Request) => ((one.body as { p_address_id: string }).p_address_id === 'home' ? refuse(code) : price(one))
      const close = () => {
        const work = address('work', 'Work', { zone_id: 4, zone: { id: 4, name_ar: 'g', name_en: 'El Gomhoreya', center_id: 7 } })
        network.answers.customer_addresses = { body: [address('home', 'Home', { zone: null }), work] }
        network.answers['rpc/price_prescription'] = refuseHome
      }
      network.answers['rpc/accept_prescription_quote'] = () => {
        close()
        return refuse(code)
      }
      if (from === 'the price') {
        let isFirst = true
        network.answers['rpc/price_prescription'] = (one: Request) => {
          if (!isFirst) return refuseHome(one)
          isFirst = false
          close()
          return refuse(code)
        }
      }
      await open()
      if (from === 'the answer') await press(/^Place order, /)
      expect(await screen.findByText('The address you chose has changed. Choose one.')).toBeTruthy()
      await userEvent.click(screen.getByRole('radio', { name: 'Work' }))
      expect(await screen.findByRole('button', { name: /^Place order, EGP\s306$/ })).toBeTruthy()
    },
  )

  it('shows the new price before anybody pays it', async () => {
    network.answers['rpc/accept_prescription_quote'] = refuse('price_changed')
    await open()
    await screen.findByRole('button', { name: /^Place order, EGP\s296$/ })
    network.answers['rpc/price_prescription'] = (one: Request) => ({ body: { ...price(one).body, cash_due_cents: 30_000 } })
    await press(/^Place order, /)
    expect((await screen.findByRole('alert')).textContent).toBe('The price changed. Check the total.')
    expect(await screen.findByRole('button', { name: /^Place order, EGP\s300$/ })).toBeTruthy()
  })

  it('is turned down after a question', async () => {
    network.answers['rpc/decline_prescription_quote'] = () => {
      db.request = quoted({ status: 'declined', closed_at: at('14:31') })
      return { status: 200, body: null }
    }
    await open()
    await press('No, thanks')
    await press('Close the request')
    await heading('You turned the quote down', 2)
    expect(sent('decline_prescription_quote')).toEqual([{ p_id: ID, p_quoted_at: at('14:20') }])
    expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'The pharmacy sent a quote2:20 PM', 'You said no2:31 PM'])
    // To another pharmacy, so it names none.
    expect(again().search).toBe(`?again=${ID}`)
  })

  it('is over when its time is, also before the database has written it down', async () => {
    network.answers['rpc/price_prescription'] = refuse('quote_expired')
    await open()
    await heading('The quote has expired', 2)
    expect(screen.getByText(/It was valid until 4:20 PM/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Place order/ })).toBeNull()
    expect(again().searchParams.get('store')).toBe(storeId(1))
  })

  it('waits for a pharmacy that closed', async () => {
    network.answers.stores = { body: [store(1, 'Mona', { section_id: 2, hours: EVENING })] }
    network.answers['rpc/price_prescription'] = (one: Request) => ({ body: { ...price(one).body, state: 'closed' } })
    await open()
    expect(await screen.findByText('The pharmacy is closed now and opens at 5 PM.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Place order/ }).matches(':disabled, [aria-disabled="true"]')).toBe(true)
    expect(screen.getByRole('button', { name: 'No, thanks' }).matches(':disabled')).toBe(false)
  })

  it.each([
    ['was deleted', { address_id: null }], ['is in another area now', { zone_id: 4 }],
  ])('asks where to when the address %s', async (_, more) => {
    db.request = quoted(more)
    await open()
    expect(await screen.findByText('The address you chose has changed. Choose one.')).toBeTruthy()
    expect(sent('price_prescription')).toEqual([])
    await userEvent.click(screen.getByRole('radio', { name: 'Work' }))
    expect(await screen.findByRole('button', { name: /^Place order, EGP\s306$/ })).toBeTruthy()
    expect(sent('price_prescription')).toEqual([{ p_id: ID, p_address_id: 'work', p_use_wallet: false }])
  })
})

it('says why the pharmacy could not help', async () => {
  db.request = request({ status: 'rejected', status_reason: 'The photo is not clear', closed_at: at('14:20') })
  await open()
  await heading('The pharmacy couldn’t take your order', 2)
  expect(screen.getByText('The pharmacy’s reason: “The photo is not clear”')).toBeTruthy()
  expect((await lines()).at(-1)).toBe('The pharmacy said noThe photo is not clear')
  expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'The pharmacy said no2:20 PM'])
  expect(again().search).toBe(`?again=${ID}`)
  expect(screen.queryByText('Updates live')).toBeNull()
})

describe('my orders', () => {
  const list = (title: string) => within(screen.getByRole('region', { name: title })).getAllByRole('listitem').map((row) => row.textContent)

  it('has prescriptions among the orders', async () => {
    network.answers.orders = ({ query }: Request) => ({ body: query.status?.includes('delivered') ? [{ ...order('delivered'), id: 'old', created_at: at('12:00') }] : [] })
    network.answers.prescription_requests = ({ query }: Request) => ({
      body: query.status?.includes('pending') ? [quoted()] : [request({ id: 'late', status: 'expired', quoted_at: at('13:10'), created_at: at('13:00') }), request({ id: 'no', status: 'declined', created_at: at('11:00') })],
    })
    await openPage('/orders')
    await heading('My orders', 1)
    await waitFor(() => expect(list('Current')).toEqual([expect.stringMatching(/^MMonaQuote waitingPrescription orderToday 2:14 PM$/)]))
    expect(screen.getAllByText('Prescription order')).toHaveLength(3)
    // What a pharmacist wrote is in no menu.
    expect(screen.queryByRole('button', { name: /Order again/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Send it again Mona' })).toHaveLength(2)
    expect(document.body.textContent).toContain('Quote expired')
    expect(document.body.textContent).toContain('Turned down')
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('the chat on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })
  const field = () => screen.findByRole('textbox', { name: 'Message the pharmacy' })
  const say = async (text: string) => {
    await userEvent.type(await field(), text)
    await press('Send')
  }
  /** The database takes a message, and has it from then on. */
  const take = ({ body }: Request) => {
    const { p_message_id, p_body } = body as { p_message_id: string; p_body: string }
    if (/\d{7}/.test(p_body)) return { body: 'blocked' }
    db.request.messages.push(message(p_message_id, 'customer', p_body, '14:59'))
    return { body: 'sent' }
  }

  it('says who wrote what, in the order of time', async () => {
    db.request = quoted({
      messages: [message('b', 'customer', 'OK', '14:18'), message('a', 'pharmacy', 'We have the 48.', '14:17', { photo_path: 'prescription/box.webp' }), message('c', 'customer', 'Not the Otrivin', '14:21')],
      past: [{ quoted_at: at('14:19'), items: [{ name: 'Otrivin', pieces: 1, price_cents: 4800 }], prep_minutes: 20, note: null }],
    })
    await open()
    const said = await lines()
    expect(said.slice(1, 4)).toEqual(['One box2:14 PM', 'We have the 48.2:17 PM', 'OK2:18 PM'])
    expect(said[4]).toBe('Quote, 2:19 PM EGP 63Replaced')
    expect(said[5]).toContain('Augmentin 1g')
    expect(said[6]).toBe('Not the Otrivin2:21 PM')
    expect(await screen.findByRole('button', { name: /^Enlarge Photo from .Mona/ })).toBeTruthy()
    const mine = within(await chat()).getAllByRole('listitem').filter((one) => one.dataset.mine === 'true').map(seenText)
    expect(mine).toEqual(['One box2:14 PM', 'OK2:18 PM', 'Not the Otrivin2:21 PM'])
  })

  it('sends a message once, and shows it at once', async () => {
    let answer = () => {}
    network.answers['rpc/send_prescription_message'] = async (one: Request) => {
      await new Promise<void>((resolve) => (answer = resolve))
      return take(one)
    }
    await open()
    await say('  Is it there? ')
    expect((await lines()).at(-1)).toBe('Is it there?Sending')
    expect(((await field()) as HTMLTextAreaElement).value).toBe('')
    await act(async () => answer())
    await waitFor(async () => expect((await lines()).at(-1)).toBe('Is it there?2:59 PM'))
    expect((await lines()).filter((line) => line?.startsWith('Is it there?'))).toHaveLength(1)
    // What the page shows goes along, so that the pharmacy knows what an answer is about.
    expect(sent('send_prescription_message')).toMatchObject([{ p_id: ID, p_body: 'Is it there?', p_seen: at('14:14') }])
  })

  it('tries again under the same name after the connection was gone', async () => {
    network.answers['rpc/send_prescription_message'] = { status: 503, body: {} }
    await open()
    await say('Hello')
    await waitFor(async () => expect((await lines()).at(-1)).toBe('HelloNot sentTry again'))
    network.answers['rpc/send_prescription_message'] = take
    await press('Try again')
    await waitFor(async () => expect((await lines()).at(-1)).toBe('Hello2:59 PM'))
    const [first, second] = sent('send_prescription_message') as { p_message_id: string }[]
    expect(second?.p_message_id).toBe(first?.p_message_id)
  })

  it('gives a message with a phone number back, and says why', async () => {
    network.answers['rpc/send_prescription_message'] = take
    await open()
    await say('Call 01012345678')
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Phone numbers and links can’t be sent.*Laffa can see this attempt\.$/)
    expect(((await field()) as HTMLTextAreaElement).value).toBe('Call 01012345678')
    expect((await lines()).at(-1)).toBe('One box2:14 PM')
    await userEvent.type(await field(), '!')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps what was written when the chat closes', async () => {
    network.answers['rpc/send_prescription_message'] = () => {
      db.request = quoted({ status: 'rejected', status_reason: 'Out of stock', closed_at: at('14:58') })
      return refuse('chat_closed')
    }
    await open()
    await say('Hello')
    await screen.findByText('This chat is closed. You can still read it.')
    expect(screen.getByText('Hello').parentElement?.textContent).toBe('Not sent: Hello')
    expect(screen.queryByRole('textbox', { name: 'Message the pharmacy' })).toBeNull()
  })

  it('says that it was read, as far as the page shows it', async () => {
    db.request = request({ customer_unread: 1, messages: [message('a', 'pharmacy', 'Hi', '14:17')] })
    await open()
    await waitFor(() => expect(sent('read_prescription_messages')).toEqual([{ p_id: ID, p_seen: at('14:17') }]))
  })

  it('goes on once the price ran out, as long as the pharmacy owes an answer', async () => {
    db.request = quoted({ expires_at: at('14:50'), closes_at: null, waiting_since: at('14:49'), messages: [message('a', 'customer', 'Still there?', '14:49')] })
    await open()
    await heading('Expired', 2)
    expect(screen.getByText('Ask the pharmacy for a new quote.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^(Accept|Place|No, thanks)/ })).toBeNull()
    expect(await field()).toBeTruthy()
  })

  it('says that a chat without a quote stopped', async () => {
    db.request = request({ status: 'expired', closed_at: at('14:50'), waiting_since: null, messages: [message('a', 'pharmacy', 'Which one?', '14:17')] })
    await open()
    await heading('The chat was closed', 2)
    expect((await lines()).at(-1)).toBe('The chat was closed')
    expect(again().searchParams.get('store')).toBe(storeId(1))
  })

  it('stays open with the order, and closes with it', async () => {
    db = { request: quoted({ status: 'accepted', closed_at: at('14:31'), closes_at: null }), order: order('picked_up') }
    await open('chat')
    const said = await lines()
    expect(said.at(-1)).toBe('You accepted the quote, 2:31 PM')
    expect((await quoteCard()).getByText('You accepted')).toBeTruthy()
    expect(await field()).toBeTruthy()
    await change({ order: order('delivered', { history: [{ id: 5, to_status: 'delivered', created_at: at('14:58'), actor_id: 'd' }] }) })
    await screen.findByText('This chat is closed. You can still read it.')
    expect((await lines()).at(-1)).toBe('Delivered, 2:58 PM')
  })
})

describe('on a phone', () => {
  beforeEach(() => {
    screenSize.isWide = false
  })

  it('has the steps in a tab of their own', async () => {
    const page = await open()
    await chat()
    expect(screen.queryByRole('list', { name: 'Order' })).toBeNull()
    await userEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(page.href()).toBe(`/orders/${ID}?view=details`)
    expect(steps()).toHaveLength(6)
    expect(screen.getByRole('button', { name: 'Cancel order' })).toBeTruthy()
    expect(screen.queryByRole('log')).toBeNull()
  })

  it('counts what is new while somebody looks at the details, and reads it only in the chat', async () => {
    db.request = request({ customer_unread: 2, messages: [message('a', 'pharmacy', 'Hi', '14:17')] })
    await open('details')
    await userEvent.click(await screen.findByRole('tab', { name: 'Chat 2 new messages' }))
    await waitFor(() => expect(sent('read_prescription_messages')).toHaveLength(1))
  })

  it('confirms in a sheet, which forgets nothing', async () => {
    db.request = quoted()
    network.answers['rpc/accept_prescription_quote'] = () => {
      db.order = order('accepted')
      db.request = { ...db.request, status: 'accepted', closed_at: at('14:31') }
      return { body: ID }
    }
    await open()
    await press('Accept quote')
    const sheet = within(await screen.findByRole('dialog', { name: 'Confirm your order' }))
    await userEvent.click(await sheet.findByRole('switch', { name: /Use EGP\s30/ }))
    await sheet.findByRole('button', { name: /^Place order, EGP\s266$/ })
    await userEvent.click(sheet.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await press('Accept quote')
    await press(/^Place order, EGP\s266$/)
    await heading('The pharmacy is preparing your order', 2)
    expect(sent('accept_prescription_quote')).toMatchObject([{ p_total_cents: 26_600, p_wallet_cents: 3000 }])
  })

  it('closes the sheet over a quote that another one replaced', async () => {
    db.request = quoted()
    await open()
    await press('Accept quote')
    await screen.findByRole('dialog', { name: 'Confirm your order' })
    await change({ request: quoted({ quoted_at: at('14:40'), items: [ITEMS[0]!] }) })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findByRole('alert')).textContent).toBe('The pharmacy changed the quote. Check it again.')
    expect(sent('accept_prescription_quote')).toEqual([])
  })

  it('leads from "No, thanks" to the field', async () => {
    db.request = quoted()
    await open()
    await press('No, thanks')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Don’t want this quote?' })).getByRole('button', { name: 'Message the pharmacy' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Message the pharmacy' })))
    expect(sent('decline_prescription_quote')).toEqual([])
  })

  it('opens an order that is over at its details', async () => {
    db = { request: quoted({ status: 'accepted', closed_at: at('14:31') }), order: order('delivered') }
    await open()
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Details' }).getAttribute('aria-selected')).toBe('true'))
  })
})

it('counts new messages in the menu and in the list', async () => {
  network.answers.orders = { body: [] }
  network.answers.prescription_requests = ({ query }: Request) => ({ body: query.or ? [{ status: 'quoted', customer_unread: 3, order: null }] : query.status?.includes('pending') ? [quoted({ customer_unread: 3 })] : [] })
  await openPage('/orders')
  expect(await screen.findAllByRole('link', { name: 'My orders, 3 new messages' })).toHaveLength(2)
  expect(within(await screen.findByRole('region', { name: 'Current' })).getByText('3 new messages')).toBeTruthy()
})

describe('what the review found', () => {
  it('accepts a new quote after the price of the one before ran out under the finger', async () => {
    db.request = quoted({ waiting_since: at('14:50'), closes_at: null })
    network.answers['rpc/accept_prescription_quote'] = refuse('quote_expired')
    await open()
    await press(/^Place order, EGP\s296$/)
    await waitFor(() => expect(sent('accept_prescription_quote')).toHaveLength(1))
    await change({ request: quoted({ quoted_at: at('14:58'), expires_at: at('16:58'), closes_at: at('16:58') }) })
    expect(await screen.findByRole('button', { name: /^Place order, EGP\s296$/ })).toBeTruthy()
    expect(screen.queryByText('The quote has expired')).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Message the pharmacy' })).toBeTruthy()
  })

  it('does not take the field away when the order arrives, and keeps what is in it', async () => {
    screenSize.isWide = false
    db = { request: quoted({ status: 'accepted', closed_at: at('14:31'), closes_at: null }), order: order('picked_up') }
    await open()
    await userEvent.type(await screen.findByRole('textbox', { name: 'Message the pharmacy' }), 'One more thing')
    await change({ order: order('delivered', { history: [{ id: 5, to_status: 'delivered', created_at: at('14:58'), actor_id: 'd' }] }) })
    await screen.findByText('This chat is closed. You can still read it.')
    expect(screen.getByText('One more thing')).toBeTruthy()
    expect(screen.getByText('Rate it or report a problem in “Details”')).toBeTruthy()
  })

  it('says once that something was read, however slow the order is to say so', async () => {
    db.request = request({ customer_unread: 1, messages: [message('a', 'pharmacy', 'Hi', '14:17')] })
    // The count never clears, as when every answer about the order is an old one.
    network.answers['rpc/read_prescription_messages'] = { status: 200, body: null }
    await open()
    await waitFor(() => expect(sent('read_prescription_messages')).toHaveLength(1))
    for (let round = 0; round < 3; round += 1) await change({})
    expect(sent('read_prescription_messages')).toHaveLength(1)
  })

  it('says it again after the answer got lost', async () => {
    db.request = request({ customer_unread: 1, messages: [message('a', 'pharmacy', 'Hi', '14:17')] })
    network.answers['rpc/read_prescription_messages'] = { status: 503, body: {} }
    await open()
    await waitFor(() => expect(sent('read_prescription_messages').length).toBeGreaterThan(0))
    const before = sent('read_prescription_messages').length
    // The next answer about the chat comes later, as every answer does.
    vi.setSystemTime(NOW + 1000)
    await change({})
    await waitFor(() => expect(sent('read_prescription_messages').length).toBeGreaterThan(before))
  })

  it('keeps a message in sight that was sent, until the chat has it', async () => {
    await open()
    await chat()
    const list = network.answers.prescription_requests!
    network.answers['rpc/send_prescription_message'] = ({ body }: Request) => {
      const { p_message_id, p_body } = body as { p_message_id: string; p_body: string }
      db.request.messages.push(message(p_message_id, 'customer', p_body, '14:59'))
      // The line is gone right after the answer.
      network.answers.prescription_requests = refuse('broken')
      return { body: 'sent' }
    }
    await userEvent.type(await screen.findByRole('textbox', { name: 'Message the pharmacy' }), 'Hello')
    await press('Send')
    await waitFor(() => expect(sent('send_prescription_message')).toHaveLength(1))
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
    expect((await lines()).at(-1)).toBe('HelloSending')
    network.answers.prescription_requests = list
    await change({})
    await waitFor(async () => expect((await lines()).filter((line) => line?.startsWith('Hello'))).toEqual(['Hello2:59 PM']))
  })
})

it('offers a quote as soon as the chat has it, and does not wait for the calmer list', async () => {
  screenSize.isWide = false
  await open()
  await chat()
  // The lists are read at once for the first of these, and then not for three seconds.
  await change({ request: request({ messages: [message('a', 'pharmacy', 'Hi', '14:17')] }) })
  await change({ request: quoted({ messages: [message('a', 'pharmacy', 'Hi', '14:17')] }) })
  expect(await screen.findByRole('button', { name: 'Accept quote' })).toBeTruthy()
})
