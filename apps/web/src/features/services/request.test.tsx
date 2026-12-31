// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, heading, network, NOW, openPage, press, refuse, resetBrowser, stubBrowser, written,
} from '../../test-kit'
import { service, servicesOf } from './test-kit'

// From the choice of a trade to a request that was sent. follow.test.tsx has what comes after.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const UPLOAD = '/functions/v1/upload-media'
const LINK = '/functions/v1/signed-media-url'
const REQUEST = '00000000-0000-4000-f000-000000000001'
const SECOND = '00000000-0000-4000-f000-000000000002'
const PROBLEM = 'The kitchen tap drips'
const trade = (id: number, name: string, icon: string) => ({ id, name_ar: `${name} ar`, name_en: name, icon, position: id })
const TRADES = [trade(1, 'Plumber', 'droplet'), trade(2, 'Electrician', 'zap'), trade(3, 'Carpenter', 'hammer')]

const signIn = (userId: string | null) => {
  mocks.client.current = deviceOf(userId)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(userId ? { ...customer, id: userId } : null))
}
const problem = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Describe the problem' })
const next = () => press('Continue')
const choose = async (name: string | RegExp) => userEvent.click(await screen.findByRole('radio', { name }))
const pick = async () => {
  const input = (await screen.findByRole('group', { name: 'Photos of the problem' })).querySelector<HTMLInputElement>('input[type=file]')
  fireEvent.change(input!, { target: { files: [new File(['x'], 'tap.jpg', { type: 'image/jpeg' })] } })
}
const sent = () => written('rpc/request_service').map(({ body }) => body as Record<string, unknown>)
const changes = new Set<() => void>()
/** Somebody turns the phone, or makes the window wider. */
const resize = (isWide: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: isWide, media: query, addEventListener: (_: string, listener: () => void) => changes.add(listener), removeEventListener: (_: string, listener: () => void) => changes.delete(listener),
  })) as never
  act(() => changes.forEach((listener) => listener()))
}
/** To the last step, with a request for now. */
async function fill(text = PROBLEM) {
  const page = await openPage('/services')
  await choose('Plumber')
  await next()
  await userEvent.type(await problem(), text)
  await next()
  await choose('Now')
  await next()
  await heading('Review your request', 2)
  return page
}

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] })
  let count = 0
  resetBrowser({
    stores: { body: [] },
    trades: { body: TRADES },
    'rpc/town_trades': { body: [{ trade_id: 1 }, { trade_id: 2 }] },
    customer_addresses: { body: [address('home', 'Home'), address('mum', 'Mum', { street: 'School street 3' })] },
    orders: { body: [] },
    prescription_requests: { body: [] },
    service_requests: { body: [] },
    'rpc/request_service': { body: REQUEST },
    [UPLOAD]: () => ({ body: { path: `service_photo/${(count += 1)}.webp` } }),
    [LINK]: { body: { url: 'https://private.test/tap.webp' } },
  })
  choosePlace(7, 3)
  signIn('user-1')
  resize(false)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('the way in', () => {
  it('is a tile among the sections, also in a town without stores', async () => {
    await openPage('/')
    const region = within(await screen.findByRole('region', { name: 'What do you need today?' }))
    expect(region.getByRole('link', { name: 'Home services' }).getAttribute('href')).toBe('/services')
  })

  it('is not there without a craftsman', async () => {
    network.answers['rpc/town_trades'] = { body: [] }
    await openPage('/')
    await heading('No stores here yet')
    expect(screen.queryByRole('link', { name: 'Home services' })).toBeNull()
  })

  it('is where the link of the section leads', async () => {
    const { href } = await openPage('/sections/craftsmen')
    await heading('Book a craftsman', 1)
    expect(href()).toBe('/services')
  })

  it('is where a banner of the section leads, if there is a craftsman', async () => {
    const banner = {
      id: 1, title_ar: 'x', title_en: 'Need a plumber?', subtitle_ar: null, subtitle_en: null, badge_ar: null, badge_en: null, button_ar: null, button_en: null,
      color: 'purple', icon: 'wrench', image_path: null, target: 'section', store_id: null, section_id: 9, coupon_id: null, center_id: null,
      starts_at: '2026-12-01T00:00:00Z', ends_at: null, is_active: true, position: 1,
    }
    network.answers.banners = { body: [banner] }
    await openPage('/')
    expect((await screen.findByRole('link', { name: /Need a plumber/ })).getAttribute('href')).toBe('/services')
    cleanup()
    network.answers['rpc/town_trades'] = { body: [] }
    await openPage('/')
    await heading('No stores here yet')
    expect(screen.queryByRole('link', { name: /Need a plumber/ })).toBeNull()
  })
})

describe('asking', () => {
  it('takes a trade, the problem, photos, an address and a time, and sends them', async () => {
    const { href } = await openPage('/services')
    await heading('Book a craftsman', 1)
    expect(screen.getByText('Step 1 of 4')).toBeTruthy()
    // Nobody here is a carpenter.
    const trades = within(await screen.findByRole('radiogroup', { name: 'What do you need?' }))
    expect(trades.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label') ?? radio.textContent)).toEqual(['Plumber', 'Electrician'])
    await choose('Electrician')
    await next()
    await heading('What’s the problem?', 2)
    expect(href()).toBe('/services?step=2&trade=2')
    await userEvent.type(await problem(), ` ${PROBLEM} `)
    await pick()
    await screen.findAllByText('Uploaded')
    expect(screen.getByText('1 of 3')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: 'Change Address' }))
    await choose('Mum')
    await next()
    await heading('When do you need it?', 2)
    await choose('Schedule')
    await choose('Tomorrow')
    await choose(/^Afternoon/)
    await next()
    await heading('Review your request', 2)
    const page = document.querySelector('main')!.textContent
    for (const part of ['Electrician', PROBLEM, 'Tomorrow · Afternoon 12–5', 'El Qusiya · El Hamra', 'School street 3', 'Cash to the craftsman when the job is done', 'The visit is free.']) {
      expect(page).toContain(part)
    }
    await press('Request craftsman')
    await waitFor(() => expect(href()).toBe(`/orders/${REQUEST}`))
    expect(sent()).toEqual([
      {
        p_attempt_id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string, p_trade_id: 2, p_description: PROBLEM, p_photos: ['service_photo/1.webp'],
        p_address_id: 'mum', p_timing: 'scheduled', p_on: '2026-12-25', p_period: 'afternoon',
      },
    ])
  })

  it('says what is missing in a step, and stays there', async () => {
    const { href } = await openPage('/services')
    await screen.findByRole('radio', { name: 'Plumber' })
    expect(screen.queryByText('Choose from the list.')).toBeNull()
    await next()
    await screen.findByText('Choose from the list.')
    await choose('Plumber')
    await next()
    await userEvent.type(await problem(), 'x')
    await next()
    expect((await problem()).getAttribute('aria-invalid')).toBe('true')
    await userEvent.type(await problem(), 'xx')
    await next()
    await heading('When do you need it?', 2)
    await next()
    await screen.findByText('Choose from the list.')
    await choose('Schedule')
    await next()
    expect(screen.getAllByText('Choose from the list.')).toHaveLength(2)
    expect(href()).toBe('/services?step=3&trade=1')
  })

  it('goes back with what was written', async () => {
    const { href, router } = await openPage('/services')
    await choose('Plumber')
    await next()
    await userEvent.type(await problem(), PROBLEM)
    await next()
    await heading('When do you need it?', 2)
    await act(async () => router.history.back())
    expect((await problem()).value).toBe(PROBLEM)
    await press('Back')
    expect((await screen.findByRole('radio', { name: 'Plumber' })).getAttribute('aria-checked')).toBe('true')
    expect(href()).toContain('trade=1')
  })

  it('starts where something is missing, wherever the link leads', async () => {
    await openPage('/services?step=4')
    await heading('What do you need?', 2)
    cleanup()
    await openPage('/services?step=4&trade=1')
    await heading('What’s the problem?', 2)
    cleanup()
    // Nobody offers it here.
    await openPage('/services?step=4&trade=3')
    await heading('What do you need?', 2)
  })

  it('keeps everything while the page is closed for a moment', async () => {
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await pick()
    await screen.findAllByText('Uploaded')
    await userEvent.click(await screen.findByRole('button', { name: 'Change Address' }))
    await choose('Mum')
    await next()
    await choose('Now')
    cleanup()
    await openPage('/services?step=4&trade=1')
    await heading('Review your request', 2)
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toMatchObject([{ p_description: PROBLEM, p_photos: ['service_photo/1.webp'], p_address_id: 'mum', p_timing: 'now' }]))
  })

  it('waits for a photo on its way, and does not go on without one that failed', async () => {
    let arrive = () => {}
    network.answers[UPLOAD] = () => new Promise((resolve) => (arrive = () => resolve({ status: 413, body: { code: 'file_too_large' } })))
    const { href } = await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await pick()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' }).getAttribute('aria-busy')).toBe('true'))
    arrive()
    await screen.findByText(/too (large|big)/i)
    await next()
    expect(href()).toBe('/services?step=2&trade=1')
    await press('Remove Photos of the problem 1')
    await next()
    await heading('When do you need it?', 2)
  })

  it('waits for a photo also when the browser goes forward', async () => {
    const { router } = await fill()
    await act(async () => router.history.go(-2))
    await problem()
    let arrive = () => {}
    network.answers[UPLOAD] = () => new Promise((resolve) => (arrive = () => resolve({ body: { path: 'service_photo/late.webp' } })))
    await pick()
    await act(async () => router.history.go(2))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' }).getAttribute('aria-busy')).toBe('true'))
    expect(screen.queryByRole('button', { name: 'Request craftsman' })).toBeNull()
    await act(async () => arrive())
    await next()
    await choose('Now')
    await next()
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toMatchObject([{ p_photos: ['service_photo/late.webp'] }]))
  })

  it('names the photo for what it is, and leads the keyboard through the addresses', async () => {
    await openPage('/services?step=2&trade=1')
    expect(await screen.findByLabelText('Take a photo or choose one')).toBeTruthy()
    await userEvent.click(await screen.findByRole('button', { name: 'Change Address' }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Home' })))
    await choose('Mum')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change Address' })))
  })

  it('forgets why an address was not saved once they take another', async () => {
    network.answers.customer_addresses = ({ method }) => (method === 'POST' ? refuse() : { body: [address('home', 'Home')] })
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await press('Change Address')
    await press('New address')
    // No courier comes for this.
    expect(screen.getByText('Helps the craftsman find you faster.')).toBeTruthy()
    await userEvent.type(screen.getByRole('textbox', { name: 'Street and building no.' }), 'River street 9')
    await next()
    await screen.findByText(/Something went wrong/)
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Address' })).getByRole('radio', { name: 'Home' }))
    expect(screen.queryByText(/Something went wrong/)).toBeNull()
  })

  it('keeps everything when the width changes', async () => {
    const page = await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await pick()
    await screen.findAllByText('Uploaded')
    await press('Change Address')
    await choose('Mum')
    resize(true)
    expect((await screen.findByRole('radio', { name: 'Mum' })).getAttribute('aria-checked')).toBe('true')
    expect((await problem()).value).toBe(PROBLEM)
    expect(screen.getAllByText('Uploaded')).toHaveLength(1)
    resize(false)
    expect((await problem()).value).toBe(PROBLEM)
    expect(await screen.findByText('School street 3')).toBeTruthy()
    expect(page.href()).toBe('/services?step=2&trade=1')
  })

  it('works without the storage of the browser', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    network.answers['rpc/request_service'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    await fill()
    await press('Request craftsman')
    await screen.findByRole('alert')
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toHaveLength(2))
    expect(sent()[1]!.p_attempt_id).toBe(sent()[0]!.p_attempt_id)
  })

  it('saves a new address on the way', async () => {
    network.answers.customer_addresses = ({ method, body }) =>
      method === 'POST' ? { body: address('river', 'Home', body as object) } : { body: [address('far', 'Far', { zone: { id: 9, name_ar: 'x', name_en: 'x', center_id: 8 } })] }
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    // The one that they have is in another town.
    await screen.findByText('This address is in another town')
    await next()
    expect(written('customer_addresses')).toHaveLength(0)
    await userEvent.type(screen.getByRole('textbox', { name: 'Street and building no.' }), 'River street 9')
    await next()
    await heading('When do you need it?', 2)
    expect(written('customer_addresses')).toHaveLength(1)
    await choose('Now')
    await next()
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toMatchObject([{ p_address_id: 'river' }]))
  })

  it('says that there are no craftsmen', async () => {
    network.answers['rpc/town_trades'] = { body: [] }
    await openPage('/services')
    await heading('No craftsmen here yet')
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
  })
})

describe('the time', () => {
  it('has seven days, and what is left of today', async () => {
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await next()
    await choose('Schedule')
    const names = (group: string) => within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio').map((radio) => radio.textContent)
    // 24 December is a Thursday.
    expect(names('Day')).toEqual(['Today', 'Tomorrow', 'Sat 26', 'Sun 27', 'Mon 28', 'Tue 29', 'Wed 30'])
    await choose('Today')
    expect(names('Time of day')).toEqual(['Evening 5–10'])
    await choose('Tomorrow')
    expect(names('Time of day')).toEqual(['Morning 9–12', 'Afternoon 12–5', 'Evening 5–10'])
  })

  it('asks again once the time has begun while the page is open', async () => {
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    await next()
    await choose('Schedule')
    await choose('Today')
    await choose(/^Evening/)
    await next()
    await heading('Review your request', 2)
    // It is three in the afternoon, and the evening begins at five.
    await act(() => vi.advanceTimersByTimeAsync(121 * 60_000))
    await heading('When do you need it?', 2)
    await screen.findByText('That time has passed. Choose another one.')
    expect(screen.queryByRole('radio', { name: 'Today' })).toBeNull()
    await choose('Tomorrow')
    await choose(/^Morning/)
    expect(screen.queryByText('That time has passed. Choose another one.')).toBeNull()
    await next()
    await heading('Review your request', 2)
  })
})

describe('what the database refuses', () => {
  it.each([
    ['time_passed', 'When do you need it?', 'That time has passed. Choose another one.'],
    ['trade_not_available', 'What do you need?', 'Nobody offers this trade right now. Choose another one.'],
    ['too_many_services', 'Review your request', 'You have 3 requests waiting for a craftsman. Wait, or cancel one.'],
  ])('%s leads to "%s"', async (code, title, text) => {
    network.answers['rpc/request_service'] = refuse(code)
    await fill()
    await press('Request craftsman')
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(text))
    await heading(title, 2)
  })

  it('a phone number in the problem is said at its field, until it is changed', async () => {
    network.answers['rpc/request_service'] = refuse('contact_not_allowed')
    await fill('Call me on 01012345678')
    await press('Request craftsman')
    await waitFor(async () => expect((await problem()).getAttribute('aria-invalid')).toBe('true'))
    expect((await problem()).value).toBe('Call me on 01012345678')
    const text = 'Don’t write your number or a link here. Only the one who accepts sees your number.'
    expect(screen.getByText(text)).toBeTruthy()
    await userEvent.type(await problem(), ' please')
    expect(screen.queryByText(text)).toBeNull()
  })
})

describe('something that is gone', () => {
  it('is said at the trades, whether it was refused or read again', async () => {
    network.answers['rpc/request_service'] = () => ((network.answers['rpc/town_trades'] = { body: [{ trade_id: 2 }] }), refuse('trade_not_available'))
    const { router } = await fill()
    await press('Request craftsman')
    await heading('What do you need?', 2)
    const text = 'Nobody offers this trade right now. Choose another one.'
    expect((await screen.findByRole('alert')).textContent).toBe(text)
    await choose('Electrician')
    expect(screen.queryByText(text)).toBeNull()
    await next()
    await problem()
    network.answers['rpc/town_trades'] = { body: [{ trade_id: 1 }] }
    await act(() => router.options.context.queryClient.invalidateQueries())
    await heading('What do you need?', 2)
    expect(screen.getByRole('alert').textContent).toBe(text)
  })

  it('is said at the address, also if it was the only one', async () => {
    network.answers.customer_addresses = { body: [address('home', 'Home')] }
    network.answers['rpc/request_service'] = () => ((network.answers.customer_addresses = { body: [] }), refuse('address_not_found'))
    await fill()
    await press('Request craftsman')
    await problem()
    await screen.findByRole('textbox', { name: 'Street and building no.' })
    expect(screen.getByRole('alert').textContent).toBe('This address doesn’t exist. Choose another.')
  })
})

describe('sending it once', () => {
  it('is a new request if the one before was called off in the meantime', async () => {
    network.answers['rpc/request_service'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    const { href } = await fill()
    await press('Request craftsman')
    await screen.findByRole('alert')
    // It had arrived, and they cancelled it from their orders. The database finds it by its attempt.
    const [first] = sent()
    network.answers['rpc/request_service'] = ({ body }) => ({ body: (body as { p_attempt_id: string }).p_attempt_id === first!.p_attempt_id ? REQUEST : SECOND })
    network.answers.service_requests = servicesOf(() => [service('cancelled'), service('pending', { id: SECOND })])
    await press('Request craftsman')
    await waitFor(() => expect(href()).toBe(`/orders/${SECOND}`))
    expect(new Set(sent().map((body) => body.p_attempt_id)).size).toBe(2)
  })

  it('does not pull somebody back who has left', async () => {
    let answer = () => {}
    network.answers['rpc/request_service'] = () => new Promise((resolve) => (answer = () => resolve(refuse('time_passed'))))
    const { href, router } = await fill()
    await press('Request craftsman')
    await act(() => router.navigate({ to: '/orders' }))
    await heading('My orders', 1)
    await act(async () => (answer(), new Promise((resolve) => setTimeout(resolve, 50))))
    expect(href()).toBe('/orders')
  })

  it('is the same request after an answer that got lost, also once the page was closed', async () => {
    network.answers['rpc/request_service'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    await fill()
    await press('Request craftsman')
    await screen.findByRole('alert')
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toHaveLength(2))
    cleanup()
    await openPage('/services?step=4&trade=1')
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toHaveLength(3))
    const attempts = sent().map((body) => body.p_attempt_id)
    expect(new Set(attempts).size).toBe(1)
  })

  it('is another one after a change', async () => {
    network.answers['rpc/request_service'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    const { router } = await fill()
    await press('Request craftsman')
    await screen.findByRole('alert')
    await act(async () => router.history.back())
    await choose('Schedule')
    await choose('Tomorrow')
    await choose(/^Morning/)
    await next()
    await press('Request craftsman')
    await waitFor(() => expect(sent()).toHaveLength(2))
    expect(sent()[1]!.p_attempt_id).not.toBe(sent()[0]!.p_attempt_id)
  })

  it('leaves an empty form behind', async () => {
    const { href } = await fill()
    await press('Request craftsman')
    await waitFor(() => expect(href()).toBe(`/orders/${REQUEST}`))
    cleanup()
    await openPage('/services?step=4&trade=1')
    expect((await problem()).value).toBe('')
  })
})

describe('a guest', () => {
  beforeEach(() => signIn(null))
  const link = () => screen.findByRole('link', { name: 'Sign in and continue' })

  it('describes the problem, signs in and goes on with it', async () => {
    await openPage('/services')
    await choose('Plumber')
    await next()
    await userEvent.type(await problem(), PROBLEM)
    await screen.findByText('Photos and address after signing in')
    expect(document.querySelector('input[type=file]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(new URL((await link()).getAttribute('href')!, 'https://laffa.test').searchParams.get('redirect')).toBe('/services?step=2&trade=1')
    cleanup()
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe(PROBLEM)
    await next()
    await heading('When do you need it?', 2)
  })

  it('finds it also after stepping back from the name that a new account still needs', async () => {
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    cleanup()
    mocks.client.current = deviceOf('user-1')
    mocks.getBootstrap.mockResolvedValue(bootstrapOf({ ...customer, status: 'incomplete' }))
    // The page that asks for the name sorts the drafts too.
    await openPage('/')
    await screen.findByRole('region', { name: 'What do you need today?' })
    cleanup()
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe(PROBLEM)
    cleanup()
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe(PROBLEM)
  })

  it('does not get further by a link', async () => {
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    cleanup()
    await openPage('/services?step=3&trade=1')
    await link()
  })

  it('finds nothing of somebody who was signed in before', async () => {
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    cleanup()
    signIn('user-2')
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe('')
    cleanup()
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe('')
  })

  it('takes nothing of an account along that has signed out on another page', async () => {
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    await userEvent.type(await problem(), PROBLEM)
    cleanup()
    signIn(null)
    await openPage('/')
    await screen.findByRole('region', { name: 'What do you need today?' })
    cleanup()
    signIn('user-1')
    await openPage('/services?step=2&trade=1')
    expect((await problem()).value).toBe('')
  })
})
