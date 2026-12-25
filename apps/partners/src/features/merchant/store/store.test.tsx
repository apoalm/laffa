// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, heading, openPage, press, refuse, resize, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createHold, createStore } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown }, upload: vi.fn() }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

let db: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
  // A Thursday, at two in the afternoon in Cairo.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00Z') })
  db = createStore()
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const both = [['a laptop', true], ['a phone', false]] as const
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const toggle = (name: string) => screen.getByRole<HTMLButtonElement>('switch', { name })
const thursday = { weekday: 4, opens_at: '13:00:00', closes_at: '02:00:00' }

describe.each(both)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('has the same four parts, and says which one is open', async () => {
    await openPage('/merchant/store')
    await heading('Store', 1)
    const nav = within(screen.getByRole('navigation', { name: 'Merchant dashboard' }))
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual(['Orders', 'Items', 'Offers', 'Store'])
    expect(nav.getByRole('link', { name: 'Store' }).getAttribute('aria-current')).toBe('page')
  })

  it('leads a new merchant through what is missing', async () => {
    db.tables.store_categories.length = 0
    db.tables.products.length = 0
    await openPage('/merchant/store')
    await screen.findByText('Set up your store')
    expect(screen.getByRole('link', { name: 'Opening hours: Add' }).getAttribute('href')).toBe('/merchant/store/hours')
    expect(screen.getByRole('link', { name: 'First category: Add' }).getAttribute('href')).toBe('/merchant/categories')
    expect(screen.getByRole('link', { name: 'First item: Add' }).getAttribute('href')).toBe('/merchant/items/new')
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('shows whether the store is open once nothing is missing', async () => {
    db.store.hours = [thursday]
    await openPage('/merchant/store')
    await screen.findByText('Open now')
    // A phone also has it beside the link to the hours.
    expect(screen.getAllByText('Closes at 2:00 AM')).toHaveLength(isWide ? 1 : 2)
    expect(screen.queryByText('Set up your store')).toBeNull()
  })

  it('closes and opens the store at once', async () => {
    db.store.hours = [thursday]
    await openPage('/merchant/store')
    await screen.findByText('Open now')
    await userEvent.click(toggle('The store opens at its hours'))
    await screen.findByText('Closed now')
    expect(screen.getByText('You closed it. It won’t open by itself, open it from here.')).toBeTruthy()
    expect(db.writes()).toMatchObject([{ method: 'PATCH', path: 'stores', query: { id: 'eq.s' }, body: { is_paused: true } }])

    db.state.answer = () => ({ status: 500, body: {} })
    await userEvent.click(toggle('The store opens at its hours'))
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(screen.getByText('Closed now')).toBeTruthy()
  })

  it('saves the details, and nothing that belongs to the admin', async () => {
    db.store.min_order_cents = 5000
    await openPage('/merchant/store/details')
    await waitFor(() => expect(field('Store name').value).toBe('مشويات التجربة'))
    expect(field('Minimum order').value).toBe('50')
    await userEvent.clear(field('Minimum order'))
    await userEvent.clear(field('Address'))
    await press('Save')
    await screen.findByText('Enter the address, 3 to 200 letters.')
    expect(db.writes()).toEqual([])
    await userEvent.type(field('Address'), 'شارع النيل')
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()[0]?.body).toEqual({
      name: 'مشويات التجربة', name_en: null, description: null, description_en: null, phone: '01000000001', address: 'شارع النيل', zone_id: 3,
      min_order_cents: 0, logo_path: null, cover_path: null,
    })
    expect(screen.getByText('Restaurants')).toBeTruthy()
    expect(screen.getByText('El Qusiya')).toBeTruthy()
  })

  it('takes nothing more while it saves', async () => {
    await openPage('/merchant/store/details')
    await waitFor(() => expect(field('Store name').value).toBe('مشويات التجربة'))
    await userEvent.type(field('Address'), ' 5')
    const { hold, release } = createHold()
    db.state.hold = hold
    await press('Save')
    await waitFor(() => expect(field('Address').matches(':disabled')).toBe(true))
    release()
    await screen.findByText('Saved.')
    expect(field('Address').matches(':disabled')).toBe(false)
  })

  it('can close the store while the menu does not load', async () => {
    db.store.hours = [thursday]
    db.state.fails = ['products']
    await openPage('/merchant/store')
    await screen.findByText('Open now')
    await userEvent.click(toggle('The store opens at its hours'))
    await screen.findByText('Closed now')
  })

  it('still opens if an admin hid the center', async () => {
    db.store.center = null
    db.store.section = null
    await openPage('/merchant/store/details')
    await waitFor(() => expect(field('Store name').value).toBe('مشويات التجربة'))
  })

  it('waits for a photo that is on its way', async () => {
    let finish: (answer: object) => void = () => {}
    // The client makes a new one for each call.
    Object.defineProperty(db.client, 'functions', { value: { invoke: () => new Promise((resolve) => (finish = resolve)) } })
    await openPage('/merchant/store/details')
    await waitFor(() => expect(field('Store name').value).not.toBe(''))
    await userEvent.upload(field('Change cover'), new File(['photo'], 'cover.png', { type: 'image/png' }))
    await press('Save')
    await screen.findByText('Wait until the photos finish uploading.')
    expect(db.writes()).toEqual([])
    finish({ data: { path: 'store_cover/1.webp' }, error: null })
    await waitFor(() => expect(screen.queryByText('Wait until the photos finish uploading.')).toBeNull())
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()[0]?.body).toMatchObject({ cover_path: 'store_cover/1.webp', logo_path: null })
  })

  it('sets the hours of the whole week', async () => {
    db.store.hours = [{ weekday: 6, opens_at: '10:00:00', closes_at: '22:00:00' }]
    await openPage('/merchant/store/hours')
    await waitFor(() => expect(field('Saturday, opens').value).toBe('10:00'))
    expect(screen.queryByLabelText('Friday, opens')).toBeNull()
    await userEvent.click(toggle('Open on Thursday'))
    await userEvent.clear(field('Thursday, closes'))
    await press('Save')
    await screen.findByText('Enter the opening and closing times.')
    await userEvent.type(field('Thursday, closes'), '02:00')
    await screen.findByText('Thursday closes at 2:00 AM, the next day.')
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()[0]).toMatchObject({
      path: 'rpc/save_store_hours',
      body: { p_hours: [{ weekday: 6, opens_at: '10:00', closes_at: '22:00' }, { weekday: 4, opens_at: '13:00', closes_at: '02:00' }] },
    })
  })

  it('copies one day to the others', async () => {
    db.store.hours = [{ weekday: 6, opens_at: '10:00:00', closes_at: '22:00:00' }]
    await openPage('/merchant/store/hours')
    await waitFor(() => expect(field('Saturday, opens').value).toBe('10:00'))
    await press('Copy Saturday to every day')
    expect(field('Friday, closes').value).toBe('22:00')
    await press('Save')
    await screen.findByText('Saved.')
    expect((db.writes()[0]?.body as { p_hours: unknown[] }).p_hours).toHaveLength(7)
  })

  it('changes the name of the account, and not the number', async () => {
    await openPage('/merchant/store/account')
    await waitFor(() => expect(field('Name').value).toBe('Hoda'))
    expect(screen.getByText('+20 10 1234 5678')).toBeTruthy()
    await userEvent.clear(field('Name'))
    await userEvent.type(field('Name'), 'هدى سعيد')
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()).toMatchObject([{ path: 'profiles', query: { id: 'eq.user-1' }, body: { full_name: 'هدى سعيد' } }])
  })

  it('says what the database refused', async () => {
    db.state.answer = () => refuse('not_allowed')
    await openPage('/merchant/store/account')
    await waitFor(() => expect(field('Name').value).toBe('Hoda'))
    await userEvent.type(field('Name'), 'ا')
    await press('Save')
    await screen.findByText('You’re not allowed to do this.')
  })

  it.each([
    ['/merchant/store/details', 'Store name'], ['/merchant/store/hours', 'Open on Friday'], ['/merchant/store/account', 'Name'],
  ])('asks before %s is left with something unsaved', async (href, label) => {
    const page = await openPage(href)
    const control = await screen.findByLabelText(label)
    await (control instanceof HTMLInputElement ? userEvent.type(control, 'x') : userEvent.click(control))
    await userEvent.click(isWide ? screen.getByRole('link', { name: 'Orders' }) : screen.getByRole('button', { name: 'Back' }))
    await screen.findByRole('dialog', { name: 'Leave without saving?' })
    expect(page.path()).toBe(href)
    await press('Leave without saving')
    await waitFor(() => expect(page.path()).not.toBe(href))
  })

  it('asks before signing out with something unsaved', async () => {
    const page = await openPage('/merchant/store/account')
    await userEvent.type(await screen.findByLabelText('Name'), 'x')
    // Not before: while the store loads, another one stands in its place.
    const main = screen.getByRole('main')
    // A phone has the button on another page only.
    if (!isWide) return
    const signOut = vi.spyOn(db.client.auth, 'signOut').mockResolvedValue({ error: null })
    await userEvent.click(within(main).getByRole('button', { name: 'Sign out' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Leave without saving?' }))
    expect(signOut).not.toHaveBeenCalled()
    await userEvent.click(sheet.getByRole('button', { name: 'Leave without saving' }))
    await waitFor(() => expect(signOut).toHaveBeenCalled())
    await waitFor(() => expect(page.path()).not.toBe('/merchant/store/account'))
  })

  it('offers to sign out', async () => {
    await openPage(isWide ? '/merchant/store/account' : '/merchant/store')
    await waitFor(() => expect(within(screen.getByRole('main')).getByRole('button', { name: 'Sign out' })).toBeTruthy())
  })
})

it('keeps what is typed when the width changes', async () => {
  await openPage('/merchant/store')
  await waitFor(() => expect(field('Store name').value).not.toBe(''))
  await userEvent.type(field('Address'), ' 5')
  resize(false)
  expect(field('Address').value).toBe('شارع الجيش 5')
  resize(true)
  expect(field('Address').value).toBe('شارع الجيش 5')
})
