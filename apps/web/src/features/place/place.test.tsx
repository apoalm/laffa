// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, test, vi } from 'vitest'

import { bootstrapOf, choosePlace, customer, heading, network, openPage, PLACES, press, refuse, resetBrowser, stubBrowser } from '../../test-kit'
import { formatPlace, parsePlace } from './place'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>() }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))

beforeAll(stubBrowser)
beforeEach(() => {
  resetBrowser()
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(null))
})
afterEach(cleanup)

describe('the cookie', () => {
  test.each([
    ['7.3', { centerId: 7, zoneId: 3 }],
    ['7.', { centerId: 7, zoneId: null }],
    [undefined, null],
    ['', null],
    ['7', null],
    ['0.3', null],
    ['7.3.1', null],
    ['<script>.', null],
    ['99999999999999999999.', null],
  ])('%s', (value, place) => {
    expect(parsePlace(value)).toEqual(place)
    if (place) expect(formatPlace(place)).toBe(value)
  })
})

describe('the home page', () => {
  it('asks a new visitor for a town', async () => {
    const { href } = await openPage('/')
    await heading('Welcome to Laffa', 1)
    expect(href()).toBe('/town')
  })

  it('opens for a town that is active', async () => {
    choosePlace(7, 3)
    const { href } = await openPage('/')
    expect(await screen.findByRole('button', { name: /El Qusiya · El Hamra/ })).toBeTruthy()
    expect(href()).toBe('/')
  })

  it('says that a town comes soon, and shows no stores', async () => {
    choosePlace(8)
    const { router } = await openPage('/')
    await heading('Laffa is coming to Manfalut soon', 1)
    expect(screen.getByText('Manfalut · Assiut')).toBeTruthy()
    expect(network.requests.some(({ path }) => path === 'stores')).toBe(false)
    await userEvent.click(screen.getByRole('link', { name: 'Choose another town' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/town'))
  })

  it.each([['a town that was hidden', '99.3'], ['a cookie that makes no sense', 'x']])('asks again for %s', async (_, value) => {
    document.cookie = `laffa_place=${value}; path=/`
    const { router } = await openPage('/')
    await heading('Welcome to Laffa', 1)
    expect(router.state.location.pathname).toBe('/town')
  })

  it('says that the towns did not load, and not that there are none', async () => {
    choosePlace(7, 3)
    network.answers.governorates = refuse()
    await openPage('/')
    await screen.findByRole('alert')
    network.answers.governorates = { body: PLACES }
    await press('Try again')
    expect(await screen.findByRole('button', { name: /El Qusiya · El Hamra/ })).toBeTruthy()
  })
})

describe('choosing a town', () => {
  it('waits for a choice. The only governorate is chosen already', async () => {
    const { href } = await openPage('/town')
    await heading('Welcome to Laffa', 1)
    expect((await screen.findByRole<HTMLInputElement>('radio', { name: 'Assiut' })).getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByRole('radio', { name: 'Minya' })).toBeNull()
    const go = screen.getByRole<HTMLButtonElement>('button', { name: 'Let’s go' })
    expect(go.disabled).toBe(true)
    expect(screen.getByText('Choose your town first')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Manfalut' }).closest('label')?.textContent).toContain('Coming soon')
    await userEvent.click(screen.getByRole('radio', { name: 'El Qusiya' }))
    await userEvent.click(go)
    await waitFor(() => expect(href()).toBe('/'))
    expect(document.cookie).toContain('laffa_place=7.')
  })

  it('goes back to the page that asked, and never to another site', async () => {
    const first = await openPage('/town?to=%2Faccount')
    await userEvent.click(await screen.findByRole('radio', { name: 'El Qusiya' }))
    await press('Let’s go')
    await waitFor(() => expect(first.href()).toBe('/account'))
    cleanup()
    const second = await openPage('/town?to=%2F%2Fevil.example')
    await screen.findByRole('radio', { name: 'El Qusiya' })
    await press('Let’s go')
    await waitFor(() => expect(second.href()).toBe('/'))
  })

  it('forgets the area only if the town is another one', async () => {
    choosePlace(7, 3)
    await openPage('/town')
    expect((await screen.findByRole('radio', { name: 'El Qusiya' })).getAttribute('aria-checked')).toBe('true')
    await press('Let’s go')
    await waitFor(() => expect(document.cookie).toContain('laffa_place=7.3'))
    cleanup()
    await openPage('/town')
    await userEvent.click(await screen.findByRole('radio', { name: 'Manfalut' }))
    await press('Let’s go')
    await waitFor(() => expect(document.cookie).toMatch(/laffa_place=8\.(;|$)/))
  })

  it('says that the towns did not load', async () => {
    network.answers.governorates = refuse()
    await openPage('/town')
    await screen.findByRole('alert')
    expect(screen.queryByRole('radio')).toBeNull()
  })
})

describe('the area', () => {
  it('is chosen in a sheet, with what delivery costs there', async () => {
    choosePlace(7)
    await openPage('/')
    expect((await screen.findAllByText('Choose your area first so you can order.')).length).toBeGreaterThan(0)
    await press(/Choose your area/)
    const sheet = within(await screen.findByRole('dialog', { name: 'Choose your area' }))
    expect(sheet.getByText('EGP 15')).toBeTruthy()
    await userEvent.click(sheet.getByRole('radio', { name: /El Gomhoreya/ }))
    expect(await screen.findByRole('button', { name: /El Qusiya · El Gomhoreya/ })).toBeTruthy()
    expect(document.cookie).toContain('laffa_place=7.4')
    expect(screen.queryByText('Choose your area first so you can order.')).toBeNull()
  })

  it('is empty again when it closed meanwhile, and the town stays', async () => {
    choosePlace(7, 5)
    await openPage('/')
    expect(await screen.findByRole('button', { name: /Choose your area/ })).toBeTruthy()
  })
})

describe('the way around', () => {
  it('has the same four places at the bottom of a phone and at the top of a wide screen', async () => {
    choosePlace(7, 3)
    await openPage('/account')
    const menus = await screen.findAllByRole('navigation', { name: 'Main menu' })
    expect(menus).toHaveLength(2)
    for (const menu of menus) {
      const links = within(menu).getAllByRole('link')
      const paths = links.map((link) => link.getAttribute('href'))
      expect(paths).toEqual(expect.arrayContaining(['/orders', '/cart', '/account']))
      expect(within(menu).getByRole('link', { name: 'Account' }).getAttribute('aria-current')).toBe('page')
    }
  })
})

describe('the account', () => {
  it('shows the town, and comes back after it changed', async () => {
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
    choosePlace(7, 3)
    const { href } = await openPage('/account')
    const row = await screen.findByRole('link', { name: /Town.*El Qusiya/ })
    await userEvent.click(row)
    await waitFor(() => expect(href()).toBe('/town?to=%2Faccount'))
  })

  it.each([
    ['shares the invite code', true],
    ['copies it where nothing can be shared', false],
  ])('%s', async (_, canShare) => {
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
    const user = userEvent.setup()
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'share', { value: canShare ? share : undefined, configurable: true })
    await openPage('/account')
    await user.click(await screen.findByRole('button', { name: 'Share your invite code' }))
    if (canShare) expect(share).toHaveBeenCalledWith(expect.objectContaining({ text: 'Sign up on Laffa with my invite code: SARA2345' }))
    else expect(await navigator.clipboard.readText()).toContain('SARA2345')
  })
})

describe('my orders', () => {
  it('asks a guest to sign in, and says that there are none yet', async () => {
    choosePlace(7, 3)
    await openPage('/orders')
    await heading('Sign in to see your orders')
    expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login?redirect=%2Forders')
    cleanup()
    mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
    await openPage('/orders')
    await heading('No orders yet')
  })
})
