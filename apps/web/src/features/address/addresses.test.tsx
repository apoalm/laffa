// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, heading, network, openPage, press, refuse, type Request, resetBrowser, stubBrowser, written,
} from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const MUM = address('mum', 'Mum’s', {
  zone_id: 4, zone: { id: 4, name_ar: 'El Gomhoreya ar', name_en: 'El Gomhoreya', center_id: 7 }, landmark: 'Pharmacy', floor: 'Second', phone: '+201298765432',
})
/** Reads give the list, and a write gives the row back. */
const answerWith = (rows: object[]) => {
  network.answers.customer_addresses = ({ method, body }: Request) =>
    method === 'GET' ? { body: rows } : { body: { ...address('saved', 'Home'), ...(body as object | undefined) } }
}
const field = (name: string) => screen.getByRole('textbox', { name })
const fill = async (name: string, text: string) => {
  await userEvent.clear(field(name))
  if (text) await userEvent.type(field(name), text)
}

beforeAll(stubBrowser)
beforeEach(() => {
  resetBrowser()
  answerWith([address('home', 'Home'), MUM])
  choosePlace(7, 3)
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  stubBrowser()
})

describe('my addresses', () => {
  it('are on the account page, with their number', async () => {
    await openPage('/account')
    expect((await screen.findByRole('link', { name: /My addresses/ })).getAttribute('href')).toBe('/account/addresses')
    await waitFor(() => expect(screen.getByRole('link', { name: /My addresses/ }).textContent).toContain('2'))
    expect(screen.getByRole('heading', { name: 'My addresses' })).toBeTruthy()
  })

  it('are not there for a guest', async () => {
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
    await openPage('/account')
    await heading('Account', 1)
    expect(screen.queryByText('My addresses')).toBeNull()
    cleanup()
    const page = await openPage('/account/addresses')
    await waitFor(() => expect(page.href()).toBe('/login?redirect=%2Faccount%2Faddresses'))
  })

  it('say where each of them is', async () => {
    await openPage('/account/addresses')
    await heading('My addresses', 1)
    const list = await screen.findByRole('list', { name: 'My addresses' })
    const [home, mum] = within(list).getAllByRole('listitem')
    expect(home?.textContent).toContain('El Hamra · Army street 14')
    expect(mum?.textContent).toContain('El Gomhoreya · Army street 14, Pharmacy, Second')
    expect(within(mum!).getByText('+20 12 9876 5432').getAttribute('dir')).toBe('ltr')
  })

  it('say that an area is closed', async () => {
    answerWith([address('home', 'Home', { zone: null })])
    await openPage('/account/addresses')
    expect(await screen.findByText('This area isn’t available now')).toBeTruthy()
  })

  it('are empty at first', async () => {
    answerWith([])
    await openPage('/account/addresses')
    await heading('No addresses yet')
  })

  it('say that they did not load', async () => {
    network.answers.customer_addresses = refuse()
    await openPage('/account/addresses')
    await screen.findByRole('alert')
    answerWith([MUM])
    await press('Try again')
    expect(await screen.findByText('Mum’s')).toBeTruthy()
  })

  it('go away after a question', async () => {
    await openPage('/account/addresses')
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Mum’s' }))
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'No, keep it' }))
    expect(written('customer_addresses')).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Delete Mum’s' }))
    answerWith([address('home', 'Home')])
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Address deleted.')).toBeTruthy()
    expect(written('customer_addresses')).toMatchObject([{ method: 'DELETE', query: { id: 'eq.mum' } }])
    await waitFor(() => expect(screen.queryByText('Mum’s')).toBeNull())
  })
})

describe('the form', () => {
  it('adds an address, in the area and with the number of the customer', async () => {
    const page = await openPage('/account/addresses/new')
    await heading('New address', 1)
    expect((await screen.findByRole('radio', { name: 'Home' })).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Mobile number' }).value).toBe('10 1234 5678')
    await fill('Street and building no.', 'Army street 14')
    await fill('Floor and flat', 'Third')
    await press('Save')
    await waitFor(() => expect(page.href()).toBe('/account/addresses'))
    expect(written('customer_addresses')).toMatchObject([
      {
        method: 'POST',
        body: { label: 'Home', zone_id: 3, street: 'Army street 14', landmark: null, floor: 'Third', phone: '+201012345678', latitude: null, longitude: null },
      },
    ])
  })

  it('takes a name of its own', async () => {
    await openPage('/account/addresses/new')
    await userEvent.click(await screen.findByRole('radio', { name: 'Other' }))
    await fill('Street and building no.', 'Army street 14')
    await press('Save')
    expect(await screen.findByText('Name this address, up to 40 letters.')).toBeTruthy()
    await fill('Name this address', 'Mum’s')
    await press('Save')
    await waitFor(() => expect(written('customer_addresses')).toMatchObject([{ body: { label: 'Mum’s' } }]))
  })

  it('names what is wrong, and sends nothing', async () => {
    choosePlace(7)
    await openPage('/account/addresses/new')
    await fill('Mobile number', '123')
    await press('Save')
    expect(await screen.findByText('Choose an area from the list.')).toBeTruthy()
    expect(screen.getByText('Enter the street and building, up to 200 letters.')).toBeTruthy()
    expect(screen.getByText(/Enter a valid mobile number/)).toBeTruthy()
    expect(written('customer_addresses')).toEqual([])
  })

  it('changes an address, and keeps what was typed when it is not saved', async () => {
    const page = await openPage('/account/addresses/mum')
    await heading('Edit address', 1)
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'Name this address' })).value).toBe('Mum’s')
    await userEvent.click(screen.getByRole('button', { name: 'Area' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Hamra/ }))
    await fill('Landmark', '')
    await fill('Street and building no.', 'Nile street 2')
    network.answers.customer_addresses = ({ method }: Request) => (method === 'GET' ? { body: [MUM] } : { status: 503, body: {} })
    await press('Save')
    expect((await screen.findByRole('alert')).textContent).toContain('Check your connection')
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Street and building no.' }).value).toBe('Nile street 2')
    answerWith([MUM])
    await press('Save')
    await waitFor(() => expect(page.href()).toBe('/account/addresses'))
    expect(written('customer_addresses').at(-1)).toMatchObject({
      method: 'PATCH', query: { id: 'eq.mum' }, body: { label: 'Mum’s', zone_id: 3, street: 'Nile street 2', landmark: null, floor: 'Second' },
    })
  })

  it('says that an address is gone', async () => {
    await openPage('/account/addresses/nothing')
    expect(await screen.findByText('This address doesn’t exist. Choose another.')).toBeTruthy()
  })

  it('needs a town first', async () => {
    document.cookie = 'laffa_place=; path=/; max-age=0'
    await openPage('/account/addresses/new')
    expect((await screen.findByRole('link', { name: 'Choose your town first' })).getAttribute('href')).toBe('/town?to=%2Faccount%2Faddresses%2Fnew')
  })
})

describe('the location', () => {
  type Answer = (found: PositionCallback, failed: PositionErrorCallback) => void
  const stubLocation = (getCurrentPosition: Answer) => vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: { getCurrentPosition } }))
  const position = { coords: { latitude: 27.44123456789, longitude: 30.81876543219 } } as GeolocationPosition

  it('goes with the address, with six digits', async () => {
    stubLocation((found) => found(position))
    await openPage('/account/addresses/new')
    await userEvent.click(await screen.findByRole('button', { name: /Share my location/ }))
    expect(await screen.findByText('Location shared')).toBeTruthy()
    await fill('Street and building no.', 'Army street 14')
    await press('Save')
    await waitFor(() => expect(written('customer_addresses')).toMatchObject([{ body: { latitude: 27.441235, longitude: 30.818765 } }]))
  })

  it.each([
    [1, 'Your browser blocks location. Allow it in its settings, or go on without it.'],
    [2, 'We couldn’t find your location. Try again, or go on without it.'],
  ])('is not needed (error %i)', async (code, text) => {
    stubLocation((_, failed) => failed({ code, PERMISSION_DENIED: 1 } as GeolocationPositionError))
    await openPage('/account/addresses/new')
    await userEvent.click(await screen.findByRole('button', { name: /Share my location/ }))
    expect(await screen.findByText(text)).toBeTruthy()
    await fill('Street and building no.', 'Army street 14')
    await press('Save')
    await waitFor(() => expect(written('customer_addresses')).toMatchObject([{ body: { latitude: null, longitude: null } }]))
  })

  it('is given up after ten seconds, and still taken if it comes later', async () => {
    let answer: PositionCallback = () => {}
    stubLocation((found) => void (answer = found))
    await openPage('/account/addresses/new')
    const button = await screen.findByRole('button', { name: /Share my location/ })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      act(() => button.click())
      expect(screen.getByRole('button', { name: /Finding your location/ })).toBeTruthy()
      act(() => void vi.advanceTimersByTime(10_000))
      expect(screen.getByText('We couldn’t find your location. Try again, or go on without it.')).toBeTruthy()
      act(() => answer(position))
      expect(screen.getByText('Location shared')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not stay behind when the address moves to another area', async () => {
    answerWith([address('home', 'Home', { latitude: 27.44, longitude: 30.81 })])
    await openPage('/account/addresses/home')
    await screen.findByText('Location shared')
    await userEvent.click(screen.getByRole('button', { name: 'Area' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Gomhoreya/ }))
    expect(await screen.findByRole('button', { name: /Share my location/ })).toBeTruthy()
    await press('Save')
    await waitFor(() => expect(written('customer_addresses')[0]?.body).toMatchObject({ zone_id: 4, latitude: null, longitude: null }))
  })

  it('stays when it was shared for this very change', async () => {
    stubLocation((found) => found(position))
    await openPage('/account/addresses/home')
    await userEvent.click(await screen.findByRole('button', { name: /Share my location/ }))
    await screen.findByText('Location shared')
    await userEvent.click(screen.getByRole('button', { name: 'Area' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('radio', { name: /El Gomhoreya/ }))
    expect(screen.getByText('Location shared')).toBeTruthy()
  })

  it('may be missing altogether', async () => {
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { geolocation: undefined }))
    await openPage('/account/addresses/new')
    await userEvent.click(await screen.findByRole('button', { name: /Share my location/ }))
    expect(await screen.findByText('We couldn’t find your location. Try again, or go on without it.')).toBeTruthy()
  })
})
