// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootstrapOf, choosePlace, EVENING, heading, network, NOW, openPage, press, refuse, resetBrowser, storeAnswers, storeId, stubBrowser,
} from '../../test-kit'
import { cartActions, currentCart } from '../cart/cart-store'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>() }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))

const PATH = `/stores/${storeId(1)}`
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const sheet = async (name: string) => within(await screen.findByRole('dialog', { name }))
const lines = () => currentCart()?.lines.map(({ productId, pieces, grams }) => [productId, pieces ?? `${grams} g`])
const other = {
  key: 'x', productId: 'x', optionIds: [], pieces: 3, name: 'Koshary', nameEn: null, optionNames: [], unitCents: 4500, beforeCents: null,
}

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  resetBrowser(storeAnswers())
  cartActions.clear()
  choosePlace(7, 3)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the page of a store', () => {
  it('shows its menu by category, with the old price beside the new one', async () => {
    await openPage(PATH)
    await heading('Grills', 1)
    const grilled = within(await screen.findByRole('region', { name: 'Grilled' }))
    expect(grilled.getAllByRole('heading', { level: 3 }).map((name) => name.textContent)).toEqual(['Kofta', 'Chicken', 'Ribs'])
    expect(grilled.getAllByText('EGP 96').length).toBeGreaterThan(0)
    expect(grilled.getAllByText('EGP 120').length).toBeGreaterThan(0)
    expect(grilled.getAllByText(/Was EGP 120/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Drinks' })).queryByText(/off$/)).toBeNull()
  })

  it('has hours and an address in a sheet, with today in it', async () => {
    network.answers = { ...network.answers, ...storeAnswers({ hours: EVENING.filter(({ weekday }) => weekday !== 5) }) }
    await openPage(PATH)
    await userEvent.click(await screen.findByRole('button', { name: /Hours & address/ }))
    const info = await sheet('Opening hours')
    expect(info.getByRole('row', { name: /Thursday.*Today.*5 PM – 11 PM/ })).toBeTruthy()
    expect(info.getByRole('row', { name: /Friday.*Closed/ })).toBeTruthy()
    expect(info.getByText('Army street')).toBeTruthy()
    expect(info.getByRole('link', { name: 'Call' }).getAttribute('href')).toBe('tel:01012345678')
  })

  it('names the category in front of the reader, and goes to the one that is pressed', async () => {
    await openPage(PATH)
    const menu = within(await screen.findByRole('navigation', { name: 'Menu' }))
    expect(menu.getByRole('button', { name: /Grilled/ }).getAttribute('aria-current')).toBe('true')
    const drinks = screen.getByRole('region', { name: 'Drinks' })
    const jump = vi.spyOn(drinks, 'scrollIntoView')
    await userEvent.click(menu.getByRole('button', { name: /Drinks/ }))
    expect(jump).toHaveBeenCalled()
    drinks.getBoundingClientRect = () => ({ top: 60, bottom: 900 }) as DOMRect
    screen.getByRole('region', { name: 'Grilled' }).getBoundingClientRect = () => ({ top: -900, bottom: 60 }) as DOMRect
    act(() => void window.dispatchEvent(new Event('scroll')))
    await waitFor(() => expect(menu.getByRole('button', { name: /Drinks/ }).getAttribute('aria-current')).toBe('true'))
  })

  it.each([
    ['is not there', () => (network.answers.stores = { body: [] }), PATH],
    ['has a wrong link', () => {}, '/stores/nothing'],
  ])('says so when the store %s', async (_, prepare, path) => {
    prepare()
    await openPage(path)
    await heading('This store isn’t here')
  })

  it('does not call a store gone that did not load', async () => {
    network.answers.stores = refuse()
    await openPage(PATH)
    await screen.findByRole('alert')
    expect(screen.queryByText('This store isn’t here')).toBeNull()
  })
})

describe('adding', () => {
  it('puts something simple in the cart at once, and takes it back', async () => {
    await openPage(PATH)
    await press('Add Cola')
    expect(lines()).toEqual([['cola', 1]])
    await screen.findByText('Cola added to your cart')
    await press('Undo')
    expect(currentCart()).toBeNull()
  })

  it('counts on the card, down to nothing', async () => {
    await openPage(PATH)
    await press('Add Cola')
    const card = within(screen.getByRole('article', { name: 'Cola' }))
    await userEvent.click(card.getByRole('button', { name: 'More Cola' }))
    expect(lines()).toEqual([['cola', 2]])
    await userEvent.click(card.getByRole('button', { name: 'Less Cola' }))
    await userEvent.click(card.getByRole('button', { name: 'Less Cola' }))
    expect(currentCart()).toBeNull()
    expect(button('Add Cola')).toBeTruthy()
  })

  it('starts with a quarter of a kilo', async () => {
    await openPage(PATH)
    await press('Add Tomatoes')
    expect(lines()).toEqual([['tomato', '250 g']])
    expect(currentCart()?.lines[0]).toMatchObject({ unitCents: 3550 })
    const card = within(screen.getByRole('article', { name: 'Tomatoes' }))
    await userEvent.click(card.getByRole('button', { name: 'More Tomatoes' }))
    expect(card.getByText('½ kg')).toBeTruthy()
  })

  it('asks for the choices of an item, and works the price out', async () => {
    await openPage(PATH)
    await press('Add Kofta')
    const kofta = await sheet('Kofta')
    await userEvent.click(await kofta.findByRole('radio', { name: /Small/ }))
    await userEvent.click(kofta.getByRole('checkbox', { name: /Cheese/ }))
    await userEvent.click(kofta.getByRole('button', { name: 'More Kofta' }))
    await userEvent.click(kofta.getByRole('button', { name: /^Add to cart · EGP\s222$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(currentCart()?.lines).toMatchObject([
      { productId: 'kofta', optionIds: ['small', 'cheese'], pieces: 2, unitCents: 11_100, beforeCents: 13_500, optionNames: ['Small', 'Cheese'] },
    ])
  })

  it('says which choice is missing, and goes to it', async () => {
    await openPage(PATH)
    await press('Add Kofta')
    const kofta = await sheet('Kofta')
    await kofta.findByRole('radio', { name: /Small/ })
    await userEvent.click(kofta.getByRole('button', { name: /^Add to cart/ }))
    expect(kofta.getByText('Choose Size')).toBeTruthy()
    expect(kofta.getByRole('radiogroup', { name: 'Size' }).contains(document.activeElement)).toBe(true)
    expect(currentCart()).toBeNull()
  })

  it('stops at the limit of the extras, and never offers what is sold out', async () => {
    await openPage(PATH)
    await press('Add Kofta')
    const kofta = await sheet('Kofta')
    const box = (name: RegExp) => kofta.getByRole<HTMLButtonElement>('checkbox', { name })
    await kofta.findByRole('radio', { name: /Small/ })
    expect(box(/Pickles/).disabled).toBe(true)
    await userEvent.click(box(/Cheese/))
    await userEvent.click(box(/Tahini/))
    expect(kofta.getByText('Limit reached · 2')).toBeTruthy()
    expect([box(/Salad/).disabled, box(/Cheese/).disabled]).toEqual([true, false])
    await userEvent.click(box(/Cheese/))
    expect(box(/Salad/).disabled).toBe(false)
  })

  it('does not add an item whose choices did not load', async () => {
    const { products } = storeAnswers()
    network.answers.products = (request) => (request.query.id ? refuse() : products(request))
    await openPage(PATH)
    await press('Add Kofta')
    const kofta = await sheet('Kofta')
    await kofta.findByRole('alert')
    expect(kofta.getByRole<HTMLButtonElement>('button', { name: /^Add to cart/ }).disabled).toBe(true)
    network.answers.products = products
    await userEvent.click(kofta.getByRole('button', { name: 'Try again' }))
    await kofta.findByRole('radio', { name: /Small/ })
  })

  it('asks before the cart of another store goes', async () => {
    const start = () => cartActions.add({ id: storeId(2), name: 'Koshary house', centerId: 7 }, other)
    start()
    await openPage(PATH)
    await press('Add Cola')
    const dialog = within(await screen.findByRole('alertdialog'))
    expect(dialog.getByText(/3 items from Koshary house/)).toBeTruthy()
    await userEvent.click(dialog.getByRole('button', { name: 'No, keep my cart' }))
    expect(lines()).toEqual([['x', 3]])
    await press('Add Cola')
    await press('Yes, empty it')
    expect(lines()).toEqual([['cola', 1]])
  })
})

describe('what cannot be ordered', () => {
  it('is an item that is sold out, or needs a prescription', async () => {
    await openPage(PATH)
    await heading('Ribs')
    expect(screen.queryByRole('button', { name: 'Add Ribs' })).toBeNull()
    expect(screen.getByText('Sold out')).toBeTruthy()
    expect(button('Add Pills').disabled).toBe(true)
    expect(screen.getByText('Needs prescription')).toBeTruthy()
    expect(screen.getByText('Prescription items can’t be ordered online yet')).toBeTruthy()
  })

  it.each([
    ['closed', { hours: EVENING }, /Ordering opens 5 PM/],
    ['paused', { is_paused: true }, 'Paused for now, try again soon'],
  ])('is everything of a store that is %s', async (_, more, text) => {
    network.answers = { ...network.answers, ...storeAnswers(more) }
    await openPage(PATH)
    await heading('Cola')
    expect(button('Add Cola').disabled).toBe(true)
    expect(screen.getAllByText(text).length).toBeGreaterThan(0)
  })
})

describe('the town of a store', () => {
  it('is chosen by its link for somebody new', async () => {
    document.cookie = 'laffa_place=; path=/; max-age=0'
    await openPage(PATH)
    await heading('Grills', 1)
    await waitFor(() => expect(document.cookie).toMatch(/laffa_place=7\./))
  })

  it('has to be the one of the visitor before they can order', async () => {
    choosePlace(8)
    await openPage(PATH)
    await heading('This store is in El Qusiya')
    expect(button('Add Cola').disabled).toBe(true)
    await press('Change town to El Qusiya')
    await waitFor(() => expect(button('Add Cola').disabled).toBe(false))
    expect(document.cookie).toMatch(/laffa_place=7\./)
  })
})

describe('the way to the cart', () => {
  it('shows what is in it, and what it costs', async () => {
    network.answers['rpc/quote_cart'] = refuse()
    await openPage(PATH)
    await heading('Cola')
    expect(screen.queryByRole('link', { name: /View cart/ })).toBeNull()
    await press('Add Cola')
    await userEvent.click(within(screen.getByRole('article', { name: 'Cola' })).getByRole('button', { name: 'More Cola' }))
    const bar = await screen.findByRole('link', { name: /2 items · View cart/ })
    expect(bar.textContent).toMatch(/EGP\s40/)
    expect(bar.getAttribute('href')).toBe('/cart')
  })
})

describe('the reviews', () => {
  const review = { order_id: 'o1', reviewer_name: 'Mona', stars: 4, comment: 'Good', reply: 'Thank you', created_at: '2026-12-24T10:00:00Z' }

  it('open from the stars, with the answers of the store', async () => {
    network.answers.store_reviews = { body: [review] }
    const { href } = await openPage(PATH)
    await userEvent.click(await screen.findByRole('link', { name: /10 reviews/ }))
    await heading('Reviews', 1)
    expect(href()).toBe(`${PATH}/reviews`)
    const one = within(await screen.findByRole('article', { name: 'Mona' }))
    expect(one.getByRole('img', { name: '4 stars' })).toBeTruthy()
    expect(one.getByText('Reply from the store')).toBeTruthy()
    expect(one.getByText('Thank you')).toBeTruthy()
  })

  it('are none for a new store', async () => {
    network.answers = { ...network.answers, ...storeAnswers({ rating_avg: null, rating_count: 0 }) }
    await openPage(PATH)
    expect(await screen.findByText('No reviews yet')).toBeTruthy()
    expect(screen.getByText('New on Laffa')).toBeTruthy()
  })
})
