// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootstrapOf, choosePlace, heading, network, NOW, openPage, PLACES, press, quote, refuse, type Request, resetBrowser, storeAnswers, storeId, stubBrowser,
} from '../../test-kit'
import { cartActions, currentCart } from './cart-store'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>() }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))

const line = (productId: string, name: string, more: object = {}) => ({
  key: productId, productId, optionIds: [], pieces: 1, name, nameEn: null, optionNames: [], unitCents: 5000, beforeCents: null, ...more,
})
const priced = (product_id: string, more: object = {}) => ({
  product_id, problem: null, name: product_id, name_en: null, sale_unit: 'piece', pieces: 1, grams: null, options: [], offer_id: null,
  unit_original_cents: 5000, unit_price_cents: 5000, original_cents: 5000, total_cents: 5000, ...more,
})
const answer = (more: object = {}) => {
  network.answers['rpc/quote_cart'] = { body: quote({ lines: [priced('kofta'), priced('cola')], ...more }) }
}
const summary = () => within(screen.getByRole('region', { name: 'Order summary' }))
const valueOf = (label: string | RegExp) => summary().getByText(label).nextElementSibling?.textContent
const quotes = () => network.requests.filter(({ path }) => path === 'rpc/quote_cart').map(({ body }) => body as { p_zone_id?: number; p_items: unknown[] })

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  resetBrowser(storeAnswers())
  answer()
  cartActions.clear()
  const store = { id: storeId(1), name: 'مشويات', nameEn: 'Grills', centerId: 7 }
  cartActions.add(store, line('kofta', 'Kofta', { optionNames: [{ name: 'كبير', nameEn: 'Large' }, { name: 'جبنة', nameEn: 'Cheese' }] }))
  cartActions.add(store, line('cola', 'Cola'))
  choosePlace(7, 3)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the cart', () => {
  it('leads to the stores while it is empty', async () => {
    cartActions.clear()
    await openPage('/cart')
    await heading('Your cart is empty')
    expect(screen.getByRole('link', { name: 'Browse stores' }).getAttribute('href')).toBe('/')
  })

  it('has its lines with their choices, and a way back to the store', async () => {
    await openPage('/cart')
    await heading('Cart', 1)
    expect(await screen.findByText('Large · Cheese')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Add more items' }).getAttribute('href')).toBe(`/stores/${storeId(1)}`)
    await press('Remove Cola')
    expect(currentCart()?.lines).toHaveLength(1)
    await press('Remove Kofta')
    await heading('Your cart is empty')
  })
})

describe('what it costs', () => {
  it('comes from the database, and never from the device', async () => {
    answer({ items_original_cents: 23_500, items_discount_cents: 2400, offer_discount_cents: 2000, items_total_cents: 19_100, total_cents: 20_600 })
    await openPage('/cart')
    await waitFor(() => expect(valueOf('Total')).toMatch(/EGP\s206/))
    expect(valueOf('Items')).toMatch(/EGP\s235/)
    expect(valueOf('Item discounts')).toMatch(/− EGP\s24/)
    expect(valueOf('Order discount')).toMatch(/− EGP\s20/)
    expect(valueOf('Delivery · El Hamra')).toMatch(/EGP\s15/)
  })

  it('is pale until the new numbers are there', async () => {
    await openPage('/cart')
    await waitFor(() => expect(valueOf('Total')).toMatch(/115/))
    let reply: (value: { body: unknown }) => void = () => {}
    network.answers['rpc/quote_cart'] = () => new Promise((resolve) => (reply = resolve))
    await press('More Kofta')
    const list = summary().getByText('Total').closest('dl')
    expect(list?.getAttribute('aria-busy')).toBe('true')
    await act(async () => reply({ body: quote({ lines: [priced('kofta'), priced('cola')], total_cents: 16_500 }) }))
    await waitFor(() => expect(valueOf('Total')).toMatch(/165/))
    expect(list?.getAttribute('aria-busy')).toBeNull()
  })

  it('has no total until there is an area', async () => {
    choosePlace(7)
    network.answers['rpc/quote_cart'] = ({ body }: Request) => ({
      body: quote({ delivery_fee_cents: (body as { p_zone_id?: number }).p_zone_id ? 2000 : null, total_cents: 12_000 }),
    })
    await openPage('/cart')
    await waitFor(() => expect(summary().getByText('Delivery')).toBeTruthy())
    expect(summary().queryByText('Total')).toBeNull()
    await userEvent.click(summary().getByRole('button', { name: 'Choose your area' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Gomhoreya/ }))
    await waitFor(() => expect(valueOf('Total')).toMatch(/120/))
    expect(quotes().map(({ p_zone_id }) => p_zone_id)).toEqual([undefined, 4])
  })

  it('does not pass off the old numbers as new when a later answer fails', async () => {
    await openPage('/cart')
    await waitFor(() => expect(valueOf('Total')).toMatch(/115/))
    network.answers['rpc/quote_cart'] = refuse()
    await act(async () => void window.dispatchEvent(new Event('visibilitychange')))
    await screen.findByRole('alert')
    expect(summary().getByText('Total').closest('dl')?.getAttribute('aria-busy')).toBe('true')
    answer({ total_cents: 9000 })
    await press('Try again')
    await waitFor(() => expect(valueOf('Total')).toMatch(/90/))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('asks for another area when an admin closed this one', async () => {
    network.answers['rpc/quote_cart'] = ({ body }: Request) =>
      (body as { p_zone_id?: number }).p_zone_id ? refuse('zone_not_available') : { body: quote({ delivery_fee_cents: null, total_cents: 10_000 }) }
    // The towns that this page knows still have the area.
    const [assiut] = PLACES
    const closed = { ...assiut, centers: assiut!.centers.map((center) => ({ ...center, zones: center.zones.slice(1) })) }
    let asked = 0
    network.answers.governorates = () => ({ body: (asked += 1) === 1 ? PLACES : [closed] })
    await openPage('/cart')
    expect(await screen.findByRole('button', { name: 'Choose your area' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lets the area be changed here', async () => {
    await openPage('/cart')
    await waitFor(() => expect(valueOf('Total')).toMatch(/115/))
    await userEvent.click(summary().getByRole('button', { name: 'Change' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Gomhoreya/ }))
    await waitFor(() => expect(quotes().at(-1)?.p_zone_id).toBe(4))
  })

  it('says that it did not load, and the cart stays', async () => {
    network.answers['rpc/quote_cart'] = refuse()
    await openPage('/cart')
    await screen.findByRole('alert')
    expect(screen.getByText('Kofta')).toBeTruthy()
    answer()
    await press('Try again')
    await waitFor(() => expect(valueOf('Total')).toMatch(/115/))
  })
})

describe('what the store and the town ask for', () => {
  it.each([
    ['a minimum', { is_below_min: true, min_order_cents: 15_000, next_offer: { missing_cents: 1, min_order_cents: 1, percent: 5, amount_cents: null } }, /EGP\s50 more to reach the minimum/, /minimum order at Grills is EGP\s150/],
    ['a maximum', { is_over_max: true, items_total_cents: 117_000 }, /Split your order/, /in El Qusiya is EGP\s1,000, and yours is EGP\s1,170/],
    ['more for an offer', { next_offer: { missing_cents: 3400, min_order_cents: 20_000, percent: null, amount_cents: 2000 } }, /EGP\s34 more and you get EGP\s20 off/, /orders over EGP\s200/],
    ['nothing more, for an offer that counts', { offer_discount_cents: 2000 }, /You got EGP\s20 off from the store/, null],
  ])('is %s', async (_, more, title, hint) => {
    answer(more)
    await openPage('/cart')
    expect(await screen.findByText(title)).toBeTruthy()
    if (hint) expect(screen.getByText(hint)).toBeTruthy()
    if ('is_below_min' in more) expect(screen.queryByText(/and you get/)).toBeNull()
  })

  it.each([
    ['sold_out', 'Cola sold out. Remove it to continue.'],
    ['gone', 'Cola sold out. Remove it to continue.'],
    ['quantity', 'Cola sold out. Remove it to continue.'],
    ['options', 'The choices of Cola changed. Remove it and add it again.'],
    ['prescription', 'Prescription items can’t be ordered online yet'],
  ])('is to remove a line that is %s', async (problem, text) => {
    answer({ lines: [priced('kofta'), priced('cola', { problem, name: problem === 'gone' ? null : 'Cola', total_cents: null, original_cents: null })] })
    await openPage('/cart')
    expect(await screen.findByText(text)).toBeTruthy()
    answer({ lines: [priced('kofta')] })
    await press('Remove item')
    await waitFor(() => expect(screen.queryByText(text)).toBeNull())
    expect(currentCart()?.lines.map(({ productId }) => productId)).toEqual(['kofta'])
  })

  it('is to wait, when the store closed meanwhile', async () => {
    answer({ state: 'paused' })
    await openPage('/cart')
    expect(await screen.findByText('Paused for now, try again soon')).toBeTruthy()
  })

  it('is to start again, when the store is gone', async () => {
    await openPage('/cart')
    await waitFor(() => expect(valueOf('Total')).toMatch(/115/))
    network.answers['rpc/quote_cart'] = refuse('store_not_available')
    await press('More Kofta')
    expect(await screen.findByText('This store isn’t available right now.')).toBeTruthy()
    // Not one number of the store that is gone.
    expect(summary().queryByText('Total')).toBeNull()
    await press('Empty the cart')
    await heading('Your cart is empty')
  })

  it('names the town of the store, and not the one of the visitor', async () => {
    choosePlace(8)
    answer({ is_over_max: true, items_total_cents: 117_000 })
    await openPage('/cart')
    expect(await screen.findByText(/in El Qusiya is EGP\s1,000/)).toBeTruthy()
  })

  it('is the town of the store', async () => {
    choosePlace(8)
    await openPage('/cart')
    expect(await screen.findByText('This store is in El Qusiya')).toBeTruthy()
    expect(quotes().every(({ p_zone_id }) => p_zone_id === undefined)).toBe(true)
    await press('Change town to El Qusiya')
    await waitFor(() => expect(screen.queryByText('This store is in El Qusiya')).toBeNull())
  })
})
