// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { cartActions, currentCart, currentDiscount } from '../cart/cart-store'
import {
  bootstrapOf, choosePlace, EVENING, heading, network, NOW, offer, openPage, press, refuse, resetBrowser, store, storeId, stubBrowser, UNTIL_FOUR,
} from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>() }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))

const OPEN = [
  store(1, 'Koshary', { rating_avg: 4.3, min_order_cents: 5000, description: 'Rice and lentils' }),
  store(2, 'Grills', { rating_avg: 4.8, offers: [offer()] }),
  store(3, 'Crepe', { rating_avg: null, rating_count: 0 }),
]
const CLOSED = [store(4, 'Feteer', { hours: EVENING, rating_avg: 5 }), store(5, 'Pizza', { is_paused: true })]
const banner = (id: number, more: object = {}) => ({
  id, title_ar: `إعلان ${id}`, title_en: `Banner ${id}`, subtitle_ar: null, subtitle_en: null, badge_ar: null, badge_en: null, button_ar: null, button_en: null,
  color: 'yellow', icon: 'soup', image_path: null, target: 'store', store_id: storeId(1), section_id: null, coupon_id: null, center_id: null,
  starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: true, position: id, ...more,
})

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] })
  resetBrowser({ stores: { body: [...OPEN, ...CLOSED] } })
  choosePlace(7, 3)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** The names of the stores under a title, in their order. */
async function storesUnder(title: string) {
  const region = await screen.findByRole('region', { name: title })
  return within(region).getAllByRole('heading', { level: 3 }).map((name) => name.textContent)
}
const card = (name: string) => screen.getAllByRole('link', { name: new RegExp(name) })[0]!

describe('the home page', () => {
  it('has the open stores by their stars, new ones after them, and what opens next', async () => {
    await openPage('/')
    expect(await storesUnder('Open now')).toEqual(['Grills', 'Koshary', 'Crepe'])
    expect(await storesUnder('Closed now')).toEqual(['Feteer', 'Pizza'])
    expect(screen.getByText('3 stores')).toBeTruthy()
    expect(card('Koshary').getAttribute('href')).toBe(`/stores/${storeId(1)}`)
    expect(within(card('Koshary')).getByText(/Min\. order EGP 50/)).toBeTruthy()
    expect(within(card('Feteer')).getByText('Closed, opens 5 PM')).toBeTruthy()
    expect(within(card('Pizza')).getByText('Paused for now, try again soon')).toBeTruthy()
  })

  it('calls a store new until somebody rates it, and shows no stars', async () => {
    await openPage('/')
    await storesUnder('Open now')
    expect(within(card('Crepe')).getByText('New')).toBeTruthy()
    expect(card('Crepe').textContent).not.toMatch(/review|\d/)
    expect(card('Grills').textContent).toMatch(/4\.8.*10 reviews/)
  })

  it('has the sections with stores in them, and never the craftsmen', async () => {
    await openPage('/')
    const region = await screen.findByRole('region', { name: 'What do you need today?' })
    const links = within(region).getAllByRole('link')
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([['Restaurants', '/sections/restaurants']])
  })

  it('has a row of offers with open stores only', async () => {
    network.answers.stores = { body: [...OPEN, store(6, 'Closed offer', { hours: EVENING, offers: [offer()] })] }
    await openPage('/')
    expect(await storesUnder('Offers')).toEqual(['Grills'])
    expect(within(card('Grills')).getByText('Offer')).toBeTruthy()
  })

  it('moves a store and drops an offer when their time comes, while the page is open', async () => {
    network.answers.stores = {
      body: [store(1, 'Koshary', { hours: UNTIL_FOUR }), store(2, 'Grills', { offers: [offer({ daily_from: '12:00:00', daily_to: '16:00:00' })] })],
    }
    await openPage('/')
    expect(await storesUnder('Open now')).toEqual(['Koshary', 'Grills'])
    expect(await storesUnder('Offers')).toEqual(['Grills'])
    const before = network.requests.length
    await act(() => vi.advanceTimersByTimeAsync(61 * 60_000))
    expect(await storesUnder('Open now')).toEqual(['Grills'])
    expect(await storesUnder('Closed now')).toEqual(['Koshary'])
    expect(screen.queryByRole('region', { name: 'Offers' })).toBeNull()
    expect(network.requests).toHaveLength(before)
  })

  it('says when the first store opens if all are closed', async () => {
    network.answers.stores = { body: CLOSED }
    await openPage('/')
    expect(await screen.findByText('All stores are closed right now')).toBeTruthy()
    expect(screen.getByText(/The first opens 5 PM/)).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Open now' })).toBeNull()
  })

  it('says that the stores did not load, and not that there are none', async () => {
    network.answers.stores = refuse()
    await openPage('/')
    await screen.findByRole('alert')
    network.answers.stores = { body: OPEN }
    await press('Try again')
    expect(await storesUnder('Open now')).toHaveLength(3)
  })
})

describe('the banners', () => {
  const slides = () => screen.queryAllByRole('group', { name: /^Highlight/ })

  it('move, with a dot for each', async () => {
    network.answers.banners = { body: [banner(1), banner(2, { target: 'section', store_id: null, section_id: 1 }), banner(3)] }
    await openPage('/')
    await waitFor(() => expect(slides()).toHaveLength(3))
    expect(within(slides()[1]!).getByRole('link').getAttribute('href')).toBe('/sections/restaurants')
    expect(screen.getAllByRole('button', { name: /^Highlight \d of 3$/ })).toHaveLength(3)
  })

  it('have no dots when there is one', async () => {
    network.answers.banners = { body: [banner(1)] }
    await openPage('/')
    await waitFor(() => expect(slides()).toHaveLength(1))
    expect(screen.queryByRole('button', { name: /Highlight|Next/ })).toBeNull()
  })

  it.each([
    ['there is none', []],
    ['it is for another town', [banner(1, { center_id: 8 })]],
    ['nobody knows its coupon', [banner(1, { target: 'coupon', store_id: null, coupon_id: 1 })]],
    ['its store does not show', [banner(1, { store_id: storeId(99) })]],
    ['its section has no stores', [banner(1, { target: 'section', store_id: null, section_id: 3 })]],
    ['it ended while the page was cached', [banner(1, { ends_at: '2026-12-24T10:00:00Z' })]],
  ])('are not there when %s', async (_, body) => {
    network.answers.banners = { body }
    await openPage('/')
    await storesUnder('Open now')
    expect(slides()).toHaveLength(0)
    expect(screen.queryByRole('region', { name: 'Highlights' })).toBeNull()
  })
})

describe('a section', () => {
  it('has its own stores, and filters that stay in the link', async () => {
    network.answers.stores = { body: [...OPEN, ...CLOSED, store(8, 'Pharmacy', { section_id: 2 })] }
    const { href } = await openPage('/sections/restaurants')
    await heading('Restaurants', 1)
    expect(await screen.findByRole('heading', { name: 'Feteer' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Pharmacy' })).toBeNull()
    const chip = screen.getByRole('button', { name: 'Open now' })
    await userEvent.click(chip)
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Feteer' })).toBeNull())
    expect(href()).toBe('/sections/restaurants?open=true')
    expect(screen.getByRole('button', { name: 'Open now' }).getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Top rated' }))
    await waitFor(() => expect(href()).toContain('top=true'))
  })

  it('has no filters for one store', async () => {
    network.answers.stores = { body: [OPEN[0]] }
    await openPage('/sections/restaurants')
    await screen.findByRole('heading', { name: 'Koshary' })
    expect(screen.queryByRole('button', { name: 'Top rated' })).toBeNull()
  })

  it('says that every store is closed', async () => {
    network.answers.stores = { body: CLOSED }
    await openPage('/sections/restaurants')
    expect(await screen.findByText('All Restaurants stores are closed right now')).toBeTruthy()
  })

  it('says that there is no store yet', async () => {
    await openPage('/sections/spices')
    await heading('No stores here yet')
  })

  it.each(['/sections/nothing', '/sections/craftsmen'])('is not found at %s', async (path) => {
    await openPage(path)
    await heading('This page doesn’t exist', 1)
  })
})

describe('the search', () => {
  const found = (id: string, name: string, more: object = {}) => ({
    id, store_id: storeId(1), category_id: 'c', name, name_en: null, image_path: null, sale_unit: 'piece', price_cents: 4500, is_available: true,
    description: null, requires_prescription: false, position: 1, groups: [], ...more,
  })
  const box = () => screen.findByRole<HTMLInputElement>('searchbox', { name: 'Search stores or items' })

  it('finds stores and items, with the word marked in them', async () => {
    network.answers['rpc/search_products'] = { body: [found('a', 'Koshary large'), found('b', 'Koshary small', { store_id: storeId(2), price_cents: 10_000 })] }
    await openPage('/search?q=koshary')
    expect(await screen.findByRole('heading', { name: 'Stores' })).toBeTruthy()
    expect((await screen.findAllByText('Koshary', { selector: 'mark' })).length).toBe(3)
    expect(screen.getByRole('radio', { name: 'All · 3' }).getAttribute('aria-checked')).toBe('true')
    // The offer of the store counts here too.
    expect(screen.getByRole('article', { name: 'Koshary small' }).textContent).toMatch(/EGP\s80.*EGP\s100/)
    await userEvent.click(screen.getByRole('radio', { name: 'Items · 2' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Stores' })).toBeNull())
  })

  it('shows what was typed last, whatever answers first', async () => {
    let slow: (reply: { body: unknown }) => void = () => {}
    network.answers['rpc/search_products'] = ({ body }) => {
      const { p_query } = body as { p_query: string }
      if (p_query === 'ko') return new Promise((resolve) => (slow = resolve))
      return { body: [found('a', `Item ${p_query}`)] }
    }
    const { href } = await openPage('/search')
    await userEvent.type(await box(), 'ko')
    await waitFor(() => expect(href()).toBe('/search?q=ko'))
    await userEvent.type(await box(), 'fta')
    expect(await screen.findByText(/Item/)).toBeTruthy()
    await act(async () => slow({ body: [found('b', 'Late answer')] }))
    expect(screen.queryByText('Late answer')).toBeNull()
    expect((await box()).value).toBe('kofta')
  })

  it('says that there is nothing, and takes everything for text', async () => {
    await openPage(`/search?q=${encodeURIComponent('<b>x</b>')}`)
    await heading('No results for “<b>x</b>”')
    expect(document.querySelector('main b')).toBeNull()
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear search' })[1]!)
    await waitFor(async () => expect((await box()).value).toBe(''))
  })

  it('still shows the stores when the items do not load', async () => {
    network.answers['rpc/search_products'] = refuse()
    await openPage('/search?q=koshary')
    expect(await screen.findByRole('link', { name: /Koshary/ })).toBeTruthy()
    await screen.findByRole('alert')
  })
})

describe('the banner of a coupon', () => {
  const coupon = (more: object = {}) => ({
    id: 1, code: 'LAFFA20', discount_type: 'percent', percent: 20, amount_cents: null, max_discount_cents: 4000, min_order_cents: 10_000,
    starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-31T22:00:00Z', max_uses: 100, max_uses_per_customer: 1, first_order_only: false, center_id: null,
    section_id: null, is_active: true, ...more,
  })
  const slides = () => screen.queryAllByRole('group', { name: /^Highlight/ })
  const plain = (element: Element) => element.textContent?.replaceAll('\u00a0', ' ')
  const open = async () => {
    await openPage('/')
    await waitFor(() => expect(slides()).toHaveLength(1))
    await userEvent.click(within(slides()[0]!).getByRole('button'))
    return screen.findByRole('dialog')
  }

  beforeEach(() => {
    cartActions.clear()
    cartActions.setCoupon(null)
    network.answers.banners = { body: [banner(1, { target: 'coupon', store_id: null, coupon_id: 1 })] }
    network.answers.coupons = { body: [coupon()] }
  })

  it('says the code and its terms', async () => {
    const sheet = await open()
    expect(plain(within(sheet).getByRole('heading'))).toBe('20% off, up to EGP 40')
    for (const text of ['LAFFA20', 'Minimum orderEGP 100', 'UseOnce per customer']) expect(plain(sheet)).toContain(text)
    // The last day, and not the midnight after it.
    expect(plain(sheet)).toMatch(/Until[^\d]*31 Dec/)
    expect(plain(sheet)).not.toContain('First order only')
  })

  it('leaves out what there is no rule for', async () => {
    network.answers.coupons = { body: [coupon({ min_order_cents: 0, ends_at: null, max_uses_per_customer: 3, first_order_only: true })] }
    const sheet = await open()
    expect(plain(sheet)).not.toMatch(/Minimum order|Until/)
    expect(plain(sheet)).toMatch(/Use3 times per customer/)
    expect(plain(sheet)).toContain('First order only')
  })

  it('keeps the coupon for the cart, which may come later', async () => {
    const sheet = await open()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Use it in the cart' }))
    expect(await screen.findByText('The coupon will apply in your cart.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(currentDiscount().couponCode).toBe('LAFFA20')
    act(() => void cartActions.add({ id: storeId(1), name: 'x', nameEn: null, centerId: 7 }, {
      key: 'kofta', productId: 'kofta', optionIds: [], pieces: 1, name: 'Kofta', nameEn: null, optionNames: [], unitCents: 10_000, beforeCents: null,
    }))
    expect(currentCart()?.lines).toHaveLength(1)
    expect(currentDiscount().couponCode).toBe('LAFFA20')
  })

  it('copies the code', async () => {
    const user = userEvent.setup()
    await openPage('/')
    await waitFor(() => expect(slides()).toHaveLength(1))
    await user.click(within(slides()[0]!).getByRole('button'))
    await user.click(await screen.findByRole('button', { name: 'Copy code' }))
    await expect(navigator.clipboard.readText()).resolves.toBe('LAFFA20')
  })

  it.each([
    ['ended', { ends_at: '2026-12-24T10:00:00Z' }], ['did not start', { starts_at: '2026-12-30T00:00:00Z' }], ['is switched off', { is_active: false }],
    ['is for another town', { center_id: 8 }], ['is for a section without stores here', { section_id: 3 }],
  ])('is not there when the coupon %s', async (_, more) => {
    network.answers.coupons = { body: [coupon(more)] }
    await openPage('/')
    await storesUnder('Open now')
    await waitFor(() => expect(network.requests.some(({ path }) => path === 'coupons')).toBe(true))
    expect(slides()).toHaveLength(0)
  })
})

