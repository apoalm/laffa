// @vitest-environment jsdom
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
const QUOTE = { status: 'quoted', quoted_at: at('14:20'), expires_at: at('16:20'), prep_minutes: 20, pharmacist_note: 'Ask your doctor' }
const ITEMS = [
  { id: 1, name: 'Augmentin 1g', pieces: 1, unit_price_cents: 18_500, position: 1 }, { id: 2, name: 'Panadol', pieces: 2, unit_price_cents: 4800, position: 2 },
  { id: 3, name: 'Brufen 400', pieces: 1, unit_price_cents: null, position: 3 },
]
const request = (more: object = {}) => ({
  id: ID, number: 1042, status: 'pending', zone_name_ar: 'أ', zone_name_en: 'El Hamra', created_at: at('14:14'), quoted_at: null as string | null, expires_at: null, closed_at: null,
  prep_minutes: null, customer_note: 'One box', pharmacist_note: null, status_reason: null, items: [] as object[], store_id: storeId(1), store_name: 'Mona', store_name_en: null,
  address_id: 'home' as string | null, zone_id: 3, store: { logo_path: null, center_id: 7, section: { color: 'teal', icon: 'pill' } },
  images: [{ image_path: 'prescription/1.webp', position: 1 }], ...more,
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
  prescription: { created_at: at('14:14'), quoted_at: at('14:20'), closed_at: at('14:31'), customer_note: 'One box' }, ...more,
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
const open = () => openPage(`/orders/${ID}`)
const steps = () => within(screen.getByRole('list', { name: 'Order' })).getAllByRole('listitem').map((step) => step.textContent)
const sent = (name: string) => written(`rpc/${name}`).map(({ body }) => body)
/** The database changes, and says so. */
const change = async (next: object) => {
  Object.assign(db, next)
  await act(async () => live.channels.at(-1)?.change())
}
const again = () => new URL(screen.getByRole('link', { name: /^Send it/ }).getAttribute('href')!, 'https://laffa.test')

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  db = { request: request(), order: null }
  resetBrowser({
    orders: () => ({ body: db.order ? [db.order] : [] }),
    prescription_requests: () => ({ body: [db.request] }),
    stores: { body: [store(1, 'Mona', { section_id: 2 })] },
    customer_addresses: { body: [address('home', 'Home'), address('work', 'Work', { zone_id: 4, zone: { id: 4, name_ar: 'g', name_en: 'El Gomhoreya', center_id: 7 } })] },
    'rpc/price_prescription': price,
    '/functions/v1/signed-media-url': { body: { url: 'https://private.test/rx.webp' } },
  })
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
  it('shows what was sent, and what comes next', async () => {
    await open()
    await heading('The pharmacy is reviewing your prescription', 2)
    await heading('Order #1042', 1)
    expect(screen.getByText('Updates live')).toBeTruthy()
    expect((await screen.findByRole('button', { name: 'Enlarge Prescription' })).querySelector('img')?.src).toBe('https://private.test/rx.webp')
    expect(screen.getByText(/One box/)).toBeTruthy()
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
    await heading('Price quote from the pharmacy', 2)
  })

  it('turns into the quote without a press', async () => {
    await open()
    await heading('The pharmacy is reviewing your prescription', 2)
    await change({ request: quoted() })
    await heading('Price quote from the pharmacy', 2)
  })
})

describe('the quote', () => {
  beforeEach(() => {
    db.request = quoted()
  })

  it('says what there is, what there is not, and what it costs', async () => {
    await open()
    await heading('Price quote from the pharmacy', 2)
    expect(screen.getByText('Valid until 4:20 PM. The pharmacy needs 20 minutes to prepare it.')).toBeTruthy()
    const items = within(screen.getByRole('region', { name: 'Items' })).getAllByRole('listitem').map((item) => item.textContent?.replaceAll('\u00A0', ' ').replaceAll(/[\u2068\u2069]/g, ''))
    expect(items).toEqual(['1×Augmentin 1gEGP 185', '2×PanadolEGP 96', '–Not available: Brufen 400'])
    expect(screen.getByText('Ask your doctor')).toBeTruthy()
    expect(await screen.findByRole('button', { name: /^Accept, EGP\s296$/ })).toBeTruthy()
    expect(sent('price_prescription')).toEqual([{ p_id: ID, p_address_id: 'home', p_use_wallet: false }])
  })

  it('is accepted with a coupon and the balance, and the page goes on with the order', async () => {
    network.answers['rpc/accept_prescription_quote'] = () => {
      db.order = order('accepted')
      return { body: ID }
    }
    const { href } = await open()
    await userEvent.click(await screen.findByRole('switch', { name: /Use EGP\s30/ }))
    await screen.findByRole('button', { name: /^Accept, EGP\s266$/ })
    await userEvent.type(screen.getByRole('textbox', { name: 'Coupon' }), 'tenoff')
    await press('Apply')
    await press(/^Accept, EGP\s256$/)
    await heading('The pharmacy is preparing your order', 2)
    expect(sent('accept_prescription_quote')).toEqual([
      { p_id: ID, p_quoted_at: at('14:20'), p_address_id: 'home', p_total_cents: 25_600, p_wallet_cents: 3000, p_coupon_code: 'TENOFF' },
    ])
    expect(href()).toBe(`/orders/${ID}`)
    expect(steps()).toEqual([
      'Sent to the pharmacy2:14 PM', 'The pharmacy checked your prescription2:20 PM', 'You accepted the price2:31 PM', 'Pharmacy preparing it2:31 PM · ready in about 20 min',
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
    await press(/^Accept, /)
    expect((await screen.findByRole('alert')).textContent).toBe('The pharmacy changed the quote. Check it again.')
    expect(within(screen.getByRole('region', { name: 'Items' })).getAllByRole('listitem')).toHaveLength(1)
    network.answers['rpc/accept_prescription_quote'] = { body: ID }
    await press(/^Accept, EGP\s165$/)
    await waitFor(() => expect(sent('accept_prescription_quote').at(-1)).toMatchObject({ p_quoted_at: at('14:40'), p_total_cents: 16_500 }))
  })

  it('is not turned down unseen if it is corrected during the question', async () => {
    await open()
    await press('No, thanks')
    await screen.findByRole('alertdialog')
    await change({ request: quoted({ quoted_at: at('14:40') }) })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect((await screen.findByRole('alert')).textContent).toBe('The pharmacy changed the quote. Check it again.')
    expect(sent('decline_prescription_quote')).toEqual([])
    await press('No, thanks')
    await press('Yes, turn it down')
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
      if (from === 'the answer') await press(/^Accept, /)
      expect(await screen.findByText('The address you chose has changed. Choose one.')).toBeTruthy()
      await userEvent.click(screen.getByRole('radio', { name: 'Work' }))
      expect(await screen.findByRole('button', { name: /^Accept, EGP\s306$/ })).toBeTruthy()
    },
  )

  it('shows the new price before anybody pays it', async () => {
    network.answers['rpc/accept_prescription_quote'] = refuse('price_changed')
    await open()
    await screen.findByRole('button', { name: /^Accept, EGP\s296$/ })
    network.answers['rpc/price_prescription'] = (one: Request) => ({ body: { ...price(one).body, cash_due_cents: 30_000 } })
    await press(/^Accept, /)
    expect((await screen.findByRole('alert')).textContent).toBe('The price changed. Check the total.')
    expect(await screen.findByRole('button', { name: /^Accept, EGP\s300$/ })).toBeTruthy()
  })

  it('is turned down after a question', async () => {
    network.answers['rpc/decline_prescription_quote'] = () => {
      db.request = quoted({ status: 'declined', closed_at: at('14:31') })
      return { status: 200, body: null }
    }
    await open()
    await press('No, thanks')
    await press('Yes, turn it down')
    await heading('You turned the quote down', 2)
    expect(sent('decline_prescription_quote')).toEqual([{ p_id: ID, p_quoted_at: at('14:20') }])
    expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'The pharmacy checked your prescription2:20 PM', 'You said no2:31 PM'])
    // To another pharmacy, so it names none.
    expect(again().search).toBe(`?again=${ID}`)
  })

  it('is over when its time is, also before the database has written it down', async () => {
    network.answers['rpc/price_prescription'] = refuse('quote_expired')
    await open()
    await heading('The quote has expired', 2)
    expect(screen.getByText(/It was valid until 4:20 PM/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Accept/ })).toBeNull()
    expect(again().searchParams.get('store')).toBe(storeId(1))
  })

  it('waits for a pharmacy that closed', async () => {
    network.answers.stores = { body: [store(1, 'Mona', { section_id: 2, hours: EVENING })] }
    network.answers['rpc/price_prescription'] = (one: Request) => ({ body: { ...price(one).body, state: 'closed' } })
    await open()
    expect(await screen.findByText('The pharmacy is closed now and opens at 5 PM.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Accept/ }).matches(':disabled, [aria-disabled="true"]')).toBe(true)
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
    expect(await screen.findByRole('button', { name: /^Accept, EGP\s306$/ })).toBeTruthy()
    expect(sent('price_prescription')).toEqual([{ p_id: ID, p_address_id: 'work', p_use_wallet: false }])
  })
})

it('says why the pharmacy could not help', async () => {
  db.request = request({ status: 'rejected', status_reason: 'The photo is not clear', closed_at: at('14:20') })
  await open()
  await heading('The pharmacy couldn’t take your order', 2)
  expect(screen.getByText('“The photo is not clear”')).toBeTruthy()
  expect(steps()).toEqual(['Sent to the pharmacy2:14 PM', 'The pharmacy said no2:20 PM'])
  expect(again().search).toBe(`?again=${ID}`)
  expect(screen.queryByText('Updates live')).toBeNull()
})

describe('my orders', () => {
  const list = (title: string) => within(screen.getByRole('region', { name: title })).getAllByRole('listitem').map((row) => row.textContent)

  it('has prescriptions among the orders', async () => {
    network.answers.orders = ({ query }: Request) => ({ body: query.status?.includes('delivered') ? [{ ...order('delivered'), id: 'old', created_at: at('12:00') }] : [] })
    network.answers.prescription_requests = ({ query }: Request) => ({
      body: query.status?.includes('pending') ? [quoted()] : [request({ id: 'late', status: 'expired', created_at: at('13:00') }), request({ id: 'no', status: 'declined', created_at: at('11:00') })],
    })
    await openPage('/orders')
    await heading('My orders', 1)
    await waitFor(() => expect(list('Current')).toEqual([expect.stringMatching(/^MMonaQuote is herePrescription orderToday 2:14 PM$/)]))
    expect(screen.getAllByText('Prescription order')).toHaveLength(3)
    // What a pharmacist wrote is in no menu.
    expect(screen.queryByRole('button', { name: /Order again/ })).toBeNull()
    expect(screen.getAllByRole('link', { name: 'Send it again Mona' })).toHaveLength(2)
    expect(document.body.textContent).toContain('Quote expired')
    expect(document.body.textContent).toContain('Turned down')
  })
})
