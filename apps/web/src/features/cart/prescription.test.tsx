// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, heading, network, NOW, openPage, press, quote, refuse, type Reply, type Request, resetBrowser,
  storeAnswers, storeId, stubBrowser, written,
} from '../../test-kit'
import { cartActions, currentCart } from './cart-store'

// Items that need a prescription, from the cart to the order. checkout.test.tsx has the rest of the page.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const PHOTO = 'prescription/1.webp'
const UPLOAD = '/functions/v1/upload-media'
const LINK = '/functions/v1/signed-media-url'

/** The items of the pharmacy that need a prescription. */
let rx: string[]
const answerQuote = () => {
  network.answers['rpc/quote_cart'] = ({ body }: Request) => {
    const { p_items } = body as { p_items: { product_id: string; pieces: number }[] }
    const lines = p_items.map(({ product_id, pieces }) => ({
      product_id, problem: null, needs_prescription: rx.includes(product_id), name: product_id, name_en: null, sale_unit: 'piece', pieces, grams: null,
      options: [], offer_id: null, unit_original_cents: 5000, unit_price_cents: 5000, original_cents: 5000, total_cents: 5000,
    }))
    return { body: quote({ lines }) }
  }
}
const shop = { id: storeId(1), name: 'صيدلية', nameEn: 'Pharmacy', centerId: 7 }
const line = (productId: string, name: string) => ({
  key: productId, productId, optionIds: [], pieces: 1, name, nameEn: null, optionNames: [], unitCents: 5000, beforeCents: null,
})
const signIn = (userId: string | null) => {
  mocks.client.current = deviceOf(userId)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(userId ? { ...customer, id: userId } : null))
}

const card = () => screen.findByRole('region', { name: 'Prescription photo' })
const input = async () => (await card()).querySelector<HTMLInputElement>('input[type=file]')
const pick = async () => fireEvent.change((await input())!, { target: { files: [new File(['x'], 'rx.jpg', { type: 'image/jpeg' })] } })
const placeButton = () => screen.findByRole('button', { name: /Place order/ })
const place = async () => {
  await waitFor(async () => expect((await placeButton()).matches(':disabled, [aria-disabled="true"]')).toBe(false))
  await userEvent.click(await placeButton())
}
const orders = () => written('rpc/place_order').map(({ body }) => body as Record<string, unknown>)

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  resetBrowser({
    ...storeAnswers(),
    customer_addresses: { body: [address('home', 'Home')] },
    'rpc/place_order': { body: 'order-1' },
    orders: { body: [] },
    [UPLOAD]: { body: { path: PHOTO } },
    [LINK]: { body: { url: 'https://private.test/rx.webp' } },
  })
  rx = ['pills']
  answerQuote()
  cartActions.belongTo(null)
  cartActions.clear()
  cartActions.add(shop, line('pills', 'Augmentin'))
  cartActions.add(shop, line('cola', 'Panadol'))
  choosePlace(7, 3)
  signIn('user-1')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the photo of a prescription', () => {
  it('is asked for, says for what, and who will see it', async () => {
    await openPage('/cart')
    const box = within(await card())
    expect(box.getByText(/For .*Augmentin.*The order can’t be sent without it/).textContent).not.toContain('Panadol')
    expect(box.getByText('Only the pharmacy and Laffa see the photo. The courier doesn’t.')).toBeTruthy()
    const items = within(screen.getByRole('region', { name: 'Items' }))
    expect(items.getAllByText('Needs prescription')).toHaveLength(1)
  })

  it('stops an order without it, and says so where it belongs', async () => {
    await openPage('/cart')
    await card()
    await place()
    expect(within(await card()).getByText('Add the prescription photo to continue.')).toBeTruthy()
    expect(orders()).toEqual([])
    expect(document.activeElement).toBe(await input())
    await pick()
    await waitFor(async () => expect(within(await card()).queryByText('Add the prescription photo to continue.')).toBeNull())
  })

  it('goes along with the order', async () => {
    await openPage('/cart')
    await pick()
    expect(await within(await card()).findByText('Uploaded')).toBeTruthy()
    expect((written(UPLOAD)[0]?.body as { kind: string }).kind).toBe('prescription')
    await place()
    await heading('Your order reached the store!')
    expect(orders()).toMatchObject([{ p_prescription_path: PHOTO }])
    expect(currentCart()).toBeNull()
  })

  it('holds the button while it is on its way', async () => {
    let answer: (reply: Reply) => void = () => {}
    network.answers[UPLOAD] = () => new Promise<Reply>((resolve) => (answer = resolve))
    await openPage('/cart')
    await pick()
    await within(await card()).findByText('Uploading the photo')
    await userEvent.click(await placeButton())
    expect(orders()).toEqual([])
    expect(within(await card()).queryByText('Add the prescription photo to continue.')).toBeNull()
    await act(async () => answer({ body: { path: PHOTO } }))
    await place()
    await waitFor(() => expect(orders()).toMatchObject([{ p_prescription_path: PHOTO }]))
  })

  it('that did not arrive stops the order too', async () => {
    network.answers[UPLOAD] = { status: 503, body: {} }
    await openPage('/cart')
    await pick()
    expect(await within(await card()).findByText('The upload stopped. Tap to try again')).toBeTruthy()
    await place()
    expect(orders()).toEqual([])
  })

  it('is there again after a reload, and can be taken away', async () => {
    cartActions.belongTo('user-1')
    cartActions.setPrescription(PHOTO)
    await openPage('/cart')
    await waitFor(async () => expect((await card()).querySelector('img')?.src).toBe('https://private.test/rx.webp'))
    await press('Remove Prescription')
    expect(await input()).toBeTruthy()
    expect(currentCart()).toMatchObject({ prescriptionPath: null, lines: [{}, {}] })
  })

  it('is asked for again when it was deleted after a week, and the cart stays', async () => {
    cartActions.belongTo('user-1')
    cartActions.setPrescription(PHOTO)
    network.answers[LINK] = { status: 404, body: { code: 'media_not_found' } }
    await openPage('/cart')
    expect(await within(await card()).findByText('It was deleted after a week. The rest of your cart is unchanged.')).toBeTruthy()
    expect(currentCart()).toMatchObject({ prescriptionPath: null, lines: [{ productId: 'pills' }, { productId: 'cola' }] })
    // Every upload has a name of its own.
    network.answers[UPLOAD] = { body: { path: 'prescription/2.webp' } }
    await pick()
    await within(await card()).findByText('Uploaded')
    await place()
    await waitFor(() => expect(orders()).toMatchObject([{ p_prescription_path: 'prescription/2.webp' }]))
  })

  it('stays when only its link does not load', async () => {
    cartActions.belongTo('user-1')
    cartActions.setPrescription(PHOTO)
    network.answers[LINK] = { status: 500, body: { code: 'unknown' } }
    await openPage('/cart')
    expect(await within(await card()).findByText('Uploaded')).toBeTruthy()
    await place()
    await waitFor(() => expect(orders()).toMatchObject([{ p_prescription_path: PHOTO }]))
  })

  it('is asked for again when the database does not find it any more', async () => {
    network.answers['rpc/place_order'] = refuse('prescription_missing')
    await openPage('/cart')
    await pick()
    await within(await card()).findByText('Uploaded')
    await place()
    expect(await within(await card()).findByText('Add the photo again')).toBeTruthy()
    expect(currentCart()?.prescriptionPath).toBeNull()
  })

  it('is asked for when the pharmacy marks an item while it is in the cart', async () => {
    rx = []
    await openPage('/cart')
    await placeButton()
    expect(screen.queryByRole('region', { name: 'Prescription photo' })).toBeNull()
    network.answers['rpc/place_order'] = () => {
      rx = ['cola']
      return refuse('prescription_required')
    }
    await place()
    expect(await within(await card()).findByText('Add the prescription photo to continue.')).toBeTruthy()
    expect(within(await card()).getByText(/For .*Panadol/)).toBeTruthy()
  })

  it('is not asked for once its item is gone', async () => {
    await openPage('/cart')
    await card()
    await press('Remove Augmentin')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Prescription photo' })).toBeNull())
    await place()
    await waitFor(() => expect(orders()).toHaveLength(1))
    expect(orders()[0]).not.toHaveProperty('p_prescription_path')
  })

  it('is the one that will be sent, also when another tab took its place', async () => {
    await openPage('/cart')
    await pick()
    await within(await card()).findByText('Uploaded')
    expect((await card()).querySelector('img')?.src).toBe('blob:photo')
    act(() => cartActions.setPrescription('prescription/of-the-other-tab.webp'))
    await waitFor(async () => expect((await card()).querySelector('img')?.src).toBe('https://private.test/rx.webp'))
    expect(written(LINK).at(-1)?.body).toEqual({ path: 'prescription/of-the-other-tab.webp' })
    act(() => cartActions.setPrescription(null))
    await waitFor(async () => expect(await input()).toBeTruthy())
    await place()
    expect(within(await card()).getByText('Add the prescription photo to continue.')).toBeTruthy()
    expect(orders()).toEqual([])
  })

  it('goes along when the customer agrees to another price', async () => {
    network.answers['rpc/place_order'] = refuse('price_changed')
    await openPage('/cart')
    await pick()
    await within(await card()).findByText('Uploaded')
    await placeButton()
    network.answers['rpc/quote_order'] = {
      body: { ...quote({ total_cents: 12_500 }), coupon: null, wallet_balance_cents: 0, wallet_cents: 0, cash_due_cents: 12_500 },
    }
    await place()
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await press(/^Confirm EGP/)
    await waitFor(() => expect(orders()).toHaveLength(2))
    expect(orders()[1]).toMatchObject({ p_prescription_path: PHOTO, p_total_cents: 12_500 })
  })

  it('goes along with a second try after the answer got lost', async () => {
    network.answers['rpc/place_order'] = { status: 503, body: {} }
    await openPage('/cart')
    await pick()
    await within(await card()).findByText('Uploaded')
    await place()
    await screen.findByText(/We’re not sure your order got through/)
    network.answers['rpc/place_order'] = { body: 'order-1' }
    await place()
    await waitFor(() => expect(orders()).toHaveLength(2))
    expect(orders()[1]).toEqual(orders()[0])
    expect(orders()[1]).toMatchObject({ p_prescription_path: PHOTO })
  })

  it('does not blink while the new price is on its way', async () => {
    await openPage('/cart')
    await card()
    network.answers['rpc/quote_cart'] = () => new Promise<Reply>(() => {})
    await press('More Augmentin')
    expect(screen.getByRole('region', { name: 'Prescription photo' })).toBeTruthy()
  })
})

it('waits for a guest to sign in, and their cart stays as it is', async () => {
  signIn(null)
  await openPage('/cart')
  expect(within(await card()).getByText('You’ll add it after you sign in. Your cart stays as it is.')).toBeTruthy()
  expect(await input()).toBeNull()
  expect(screen.getByRole('link', { name: 'Sign in to order' })).toBeTruthy()
  cleanup()
  signIn('user-1')
  await openPage('/cart')
  expect(await input()).toBeTruthy()
  expect(currentCart()?.lines).toHaveLength(2)
})
