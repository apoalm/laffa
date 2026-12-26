// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, type Reply, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

type Row = { id: number; name_ar: string; name_en: string; icon: string; is_active: boolean; position: number; [column: string]: unknown }
const section = (id: number, en: string, more: object = {}): Row => ({
  id, name_ar: `${en} ar`, name_en: en, kind: 'products', color: 'teal', icon: 'pill', is_returnable: true, allows_prescription: false, is_active: true, position: id, ...more,
})
const trade = (id: number, en: string, more: object = {}): Row => ({ id, name_ar: `${en} ar`, name_en: en, icon: 'droplet', is_active: true, position: id, ...more })

/** The database, as far as these pages know it. */
let tables: Record<string, Row[]>
/** What it answers to a write in the place of doing it. */
let answer: (() => Reply) | null
let isDown = false
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method, path }) => method !== 'GET' && method !== 'HEAD' && path !== 'partner_applications')

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  answer = null
  isDown = false
  tables = {
    sections: [
      section(1, 'Restaurants', { color: 'yellow', icon: 'utensils', is_returnable: false }), section(2, 'Pharmacies'),
      section(3, 'Home services', { kind: 'service', is_returnable: null, is_active: false }),
    ],
    trades: [trade(1, 'Plumber'), trade(2, 'Painter', { is_active: false })],
  }
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } }
    if (method === 'GET') return isDown ? { status: 500, body: {} } : { body: [...(tables[path] ?? [])].sort((a, b) => a.position - b.position) }
    if (answer) return answer()
    if (path === 'rpc/reorder') {
      const { p_list, p_ids } = body as { p_list: string; p_ids: number[] }
      for (const row of tables[p_list]!) row.position = p_ids.indexOf(row.id) + 1
      return { status: 204 }
    }
    const id = Number(query.id?.replace('eq.', '')) || 9
    if (method === 'PATCH') Object.assign(tables[path]!.find((row) => row.id === id)!, body)
    else tables[path]!.push({ ...(body as Row), id })
    return { body: { id } }
  })
  mocks.client.current = stub.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

const main = () => within(screen.getByRole('main'))
const order = () => main().getAllByRole('link').map((link) => link.textContent?.replace('Hidden', '').trim())
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const radio = (name: string) => screen.getByRole('radio', { name })
const toggle = (name: string) => screen.getByRole('switch', { name })
const PRESCRIPTION = 'Has items that need a prescription'
const RETURNS = 'Items go back to the store if delivery fails'

describe('the list', () => {
  it('has the sections in their order, and says which are hidden', async () => {
    await openPage('/admin/sections')
    await heading('Sections and trades', 1)
    expect((await findRow('Restaurants')).textContent).not.toContain('Hidden')
    expect(order()).toEqual(['Restaurants', 'Pharmacies', 'Home services'])
    expect((await findRow('Home services')).textContent).toContain('Hidden')
    expect(screen.getByText('Choose from the list to edit.')).toBeTruthy()
  })

  it('goes on to the trades, which belong to the same page of the navigation', async () => {
    const page = await openPage('/admin/sections')
    await findRow('Restaurants')
    await userEvent.click(radio('Trades'))
    await findRow('Plumber')
    expect(page.path()).toBe('/admin/trades')
    expect(order()).toEqual(['Plumber', 'Painter'])
    const current = within(screen.getByRole('navigation')).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    // The second is what a phone shows in the place of the first.
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/admin/sections', '/admin/more'])
    expect(button('Add trade')).toBeTruthy()
  })

  it('leads back to More on a phone', async () => {
    screenSize.isWide = false
    const page = await openPage('/admin/sections')
    await findRow('Restaurants')
    await userEvent.click(button('Back')!)
    await waitFor(() => expect(page.path()).toBe('/admin/more'))
  })

  it('says so when it does not load, and tries again', async () => {
    isDown = true
    await openPage('/admin/sections')
    await screen.findByText('We couldn’t load this.')
    isDown = false
    await press('Try again')
    await findRow('Restaurants')
  })
})

describe('the order', () => {
  const sent = () => writes().map(({ path, body }) => [path, body])

  it('changes one step at a time, and the whole list is saved', async () => {
    await openPage('/admin/sections')
    await findRow('Restaurants')
    expect([button('Move Restaurants up').disabled, button('Move Restaurants down').disabled]).toEqual([true, false])
    expect([button('Move Home services up').disabled, button('Move Home services down').disabled]).toEqual([false, true])
    await press('Move Pharmacies down')
    expect(order()).toEqual(['Restaurants', 'Home services', 'Pharmacies'])
    await waitFor(() => expect(sent()).toEqual([['rpc/reorder', { p_list: 'sections', p_ids: [1, 3, 2] }]]))
  })

  it('takes quick presses one after the other, and the arrow keeps the focus', async () => {
    await openPage('/admin/sections')
    await findRow('Restaurants')
    await press('Move Restaurants down')
    expect(document.activeElement).toBe(button('Move Restaurants down'))
    await press('Move Restaurants down')
    expect(order()).toEqual(['Pharmacies', 'Home services', 'Restaurants'])
    // There is no way further down, so the way back up gets it.
    expect(document.activeElement).toBe(button('Move Restaurants up'))
    await waitFor(() => expect(sent().map(([, body]) => (body as { p_ids: number[] }).p_ids)).toEqual([[2, 1, 3], [2, 3, 1]]))
    await waitFor(() => expect(order()).toEqual(['Pharmacies', 'Home services', 'Restaurants']))
  })

  it('goes back when it is not saved', async () => {
    answer = () => ({ status: 500, body: {} })
    await openPage('/admin/trades')
    await findRow('Plumber')
    await press('Move Painter up')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    await waitFor(() => expect(order()).toEqual(['Plumber', 'Painter']))
    expect(sent()).toEqual([['rpc/reorder', { p_list: 'trades', p_ids: [2, 1] }]])
  })
})

describe('a section', () => {
  it('shows how it will look while it is changed', async () => {
    await openPage('/admin/sections/2')
    const title = await heading('Pharmacies', 2)
    expect(screen.getByText('How it looks on the home page')).toBeTruthy()
    const tile = () => title.closest('header')?.querySelector('span:has(> svg)')
    expect(tile()?.className).toContain('bg-teal-500')
    const before = tile()?.innerHTML
    await userEvent.click(radio('Purple'))
    await userEvent.click(radio('leaf'))
    expect(tile()?.className).toContain('bg-purple-600')
    expect(tile()?.innerHTML).not.toBe(before)
    await userEvent.type(screen.getByLabelText('English name'), ' 24')
    await heading('Pharmacies 24', 2)
    expect(writes()).toEqual([])
  })

  it('keeps its kind, and saves the rest', async () => {
    await openPage('/admin/sections/2')
    await heading('Pharmacies', 2)
    expect(screen.getByText('Products')).toBeTruthy()
    expect(screen.queryByRole('radio', { name: 'Service' })).toBeNull()
    await userEvent.click(radio('Orange'))
    await userEvent.click(toggle(RETURNS))
    await userEvent.click(toggle(PRESCRIPTION))
    await userEvent.click(toggle('Section is visible'))
    await press('Save')
    await screen.findByText('Saved.')
    expect((await findRow('Pharmacies')).textContent).toContain('Hidden')
    expect(writes()).toMatchObject([{ method: 'PATCH', path: 'sections', query: { id: 'eq.2' } }])
    expect(writes()[0]?.body).toEqual({
      name_ar: 'Pharmacies ar', name_en: 'Pharmacies', color: 'orange', icon: 'pill', is_returnable: false, allows_prescription: true, is_active: false,
    })
  })

  it('of services has nothing that could be returned', async () => {
    await openPage('/admin/sections/3')
    await heading('Home services', 2)
    expect(screen.getByText('Service')).toBeTruthy()
    expect(screen.queryByRole('switch', { name: RETURNS })).toBeNull()
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()[0]?.body).toMatchObject({ is_returnable: null })
  })

  it('that is new needs both names and an icon, and goes to the end', async () => {
    const page = await openPage('/admin/sections')
    await findRow('Restaurants')
    await press('Add section')
    await heading('New section', 2)
    expect(page.path()).toBe('/admin/sections/new')
    await press('Save')
    await screen.findByText('Choose from the list.')
    expect(screen.getAllByText('This field is required, up to 80 letters.')).toHaveLength(2)
    expect(writes()).toEqual([])
    await userEvent.type(screen.getByLabelText('Arabic name'), 'كتب')
    await userEvent.type(screen.getByLabelText('English name'), 'Books')
    await userEvent.click(radio('book-open'))
    expect(toggle(RETURNS)).toBeTruthy()
    await userEvent.click(radio('Service'))
    expect(screen.queryByRole('switch', { name: RETURNS })).toBeNull()
    expect(screen.queryByRole('switch', { name: PRESCRIPTION })).toBeNull()
    await userEvent.click(radio('Products'))
    await heading('Books', 2)
    await press('Save')
    await screen.findByText('Saved.')
    await waitFor(() => expect(page.path()).toBe('/admin/sections/9'))
    expect(order()).toEqual(['Restaurants', 'Pharmacies', 'Home services', 'Books'])
    expect(writes()[0]?.body).toEqual({
      name_ar: 'كتب', name_en: 'Books', kind: 'products', color: 'yellow', icon: 'book-open', is_returnable: true, allows_prescription: false, is_active: true, position: 4,
    })
  })

  it('keeps what was changed when it is not saved', async () => {
    answer = () => ({ status: 500, body: {} })
    await openPage('/admin/sections/2')
    await heading('Pharmacies', 2)
    await userEvent.click(radio('Purple'))
    await press('Save')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(radio('Purple').getAttribute('aria-checked')).toBe('true')
  })

  it('that is not there leads back to the list', async () => {
    await openPage('/admin/sections/77')
    await findRow('Restaurants')
    expect(await screen.findByText('Choose from the list to edit.')).toBeTruthy()
  })
})

describe('a trade', () => {
  it('has only names, an icon and whether it is visible', async () => {
    await openPage('/admin/trades/2')
    await heading('Painter', 2)
    expect(screen.queryByRole('radio', { name: 'Purple' })).toBeNull()
    await userEvent.click(radio('paint-roller'))
    await userEvent.click(toggle('Trade is visible'))
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()).toMatchObject([{ method: 'PATCH', path: 'trades', query: { id: 'eq.2' } }])
    expect(writes()[0]?.body).toEqual({ name_ar: 'Painter ar', name_en: 'Painter', icon: 'paint-roller', is_active: true })
    await waitFor(async () => expect((await findRow('Painter')).textContent).not.toContain('Hidden'))
  })

  it('is added on a phone, which then goes back to the list', async () => {
    screenSize.isWide = false
    const page = await openPage('/admin/trades')
    await findRow('Plumber')
    await press('Add trade')
    await heading('New trade', 1)
    await userEvent.type(screen.getByLabelText('Arabic name'), 'حداد')
    await userEvent.type(screen.getByLabelText('English name'), 'Blacksmith')
    await userEvent.click(radio('hammer'))
    await press('Save')
    await findRow('Blacksmith')
    expect(page.path()).toBe('/admin/trades')
    expect(writes()[0]?.body).toEqual({ name_ar: 'حداد', name_en: 'Blacksmith', icon: 'hammer', is_active: true, position: 3 })
  })
})
