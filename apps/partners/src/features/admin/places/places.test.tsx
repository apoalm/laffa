// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, refuse, type Reply, row, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const names = (en: string, ar = en) => ({ name_ar: ar, name_en: en })
type Zone = ReturnType<typeof zone>
const zone = (id: number, en: string, more: object = {}) => ({
  id, ...names(en, `${en} ar`), delivery_fee_cents: 1500, delivery_minutes: 10 as number | null, is_active: true, position: id, ...more,
})
type Center = ReturnType<typeof center>
const center = (id: number, en: string, status: string, zones: Zone[] = [], sections: number[] = []) => ({
  id, governorate_id: 1, ...names(en), status, position: id, max_order_cents: 100000, max_open_orders_per_driver: 2, max_open_now_jobs: 1, zones,
  center_sections: sections.map((section_id) => ({ section_id })),
})
type Governorate = { id: number; name_ar: string; name_en: string; position: number; centers: Center[] }
const section = (id: number, en: string, is_active = true) => ({
  id, ...names(en), kind: 'products', color: 'teal', icon: 'pill', is_returnable: true, is_active, position: id,
})

/** The database, as far as these pages know it. */
let places: Governorate[]
/** What it answers to a write in the place of doing it. */
let answer: ((table: string) => Reply | undefined) | null
let isDown = false
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method, path }) => method !== 'GET' && method !== 'HEAD' && path !== 'partner_applications')
const centers = () => places.flatMap((governorate) => governorate.centers)
const zones = () => centers().flatMap((one) => one.zones)

function write(method: string, path: string, query: Record<string, string>, body: Record<string, unknown>): Reply {
  const id = Number(query.id?.replace('eq.', ''))
  if (path === 'center_sections') {
    const sectionId = Number(body?.section_id ?? query.section_id?.replace('eq.', ''))
    const one = centers().find((candidate) => candidate.id === Number(body?.center_id ?? query.center_id?.replace('eq.', '')))!
    one.center_sections = one.center_sections.filter((link) => link.section_id !== sectionId)
    if (method === 'POST') one.center_sections.push({ section_id: sectionId })
    return { body: { section_id: sectionId } }
  }
  if (method === 'PATCH') {
    const table = path === 'zones' ? zones() : path === 'centers' ? centers() : places
    Object.assign(table.find((one) => one.id === id)!, body)
    return { body: { id } }
  }
  if (path === 'governorates') places.push({ id: 90, centers: [], ...body } as never)
  if (path === 'centers') places.find((one) => one.id === body.governorate_id)!.centers.push({ ...center(91, '', 'hidden'), ...body })
  if (path === 'zones') centers().find((one) => one.id === body.center_id)!.zones.push({ ...zone(92, ''), ...body })
  return { status: 201, body: { id: path === 'centers' ? 91 : 90 } }
}

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  answer = null
  isDown = false
  places = [
    { id: 1, ...names('Assiut'), position: 1, centers: [
      center(1, 'El Qusiya', 'active', [zone(11, 'El Hamra'), zone(12, 'El Mahatta', { delivery_fee_cents: 2050, delivery_minutes: null }), zone(13, 'Nazlet', { is_active: false })], [1]),
      center(2, 'Manfalut', 'coming_soon'),
      center(3, 'Dairut', 'hidden'),
    ] },
    { id: 2, ...names('Minya'), position: 2, centers: [] },
  ]
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } }
    if (path === 'sections') return { body: [section(1, 'Restaurants'), section(2, 'Pharmacies'), section(3, 'Old section', false)] }
    if (method === 'GET') return isDown ? { status: 500, body: {} } : { body: places }
    return answer?.(path) ?? write(method, path, query, body as never)
  })
  mocks.client.current = stub.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }))
const status = (name: string) => screen.getByRole('radio', { name })
const isChosen = (name: string) => status(name).getAttribute('aria-checked') === 'true'
const toggle = (name: string) => screen.getByRole('switch', { name })
const isOn = (name: string) => toggle(name).getAttribute('aria-checked') === 'true'
const noDialog = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

describe('the list', () => {
  it('has the centers under their governorates, and a governorate without any', async () => {
    await openPage('/admin/places')
    await heading('Places', 1)
    await findRow('El Qusiya')
    const inside = (name: string) => within(screen.getByRole('region', { name })).queryAllByRole('link').map((link) => link.textContent)
    expect(inside('Assiut governorate')).toEqual([
      expect.stringMatching(/El Qusiya.*Open areas: 2.*Open/), expect.stringMatching(/Manfalut.*No open areas.*Coming soon/), expect.stringMatching(/Dairut.*No open areas.*Hidden/),
    ])
    expect(inside('Minya governorate')).toEqual([])
    expect(screen.getByText('Choose a center from the list.')).toBeTruthy()
  })

  it('says so when it does not load, and tries again', async () => {
    isDown = true
    await openPage('/admin/places/1')
    await screen.findByText('We couldn’t load this.')
    isDown = false
    await press('Try again')
    await heading('El Qusiya', 2)
  })

  it('takes a new governorate at the end', async () => {
    await openPage('/admin/places')
    await findRow('El Qusiya')
    await press('Add governorate')
    const form = await dialog('New governorate')
    await userEvent.click(form.getByRole('button', { name: 'Add governorate' }))
    expect(await form.findAllByText('This field is required, up to 80 letters.')).toHaveLength(2)
    expect(writes()).toEqual([])
    await userEvent.type(form.getByLabelText('Arabic name'), 'سوهاج')
    await userEvent.type(form.getByLabelText('English name'), 'Sohag{Enter}')
    await screen.findByRole('region', { name: 'Sohag governorate' })
    await noDialog()
    expect(writes().map(({ body }) => body)).toEqual([{ name_ar: 'سوهاج', name_en: 'Sohag', position: 3 }])
  })

  it('takes a new center in its governorate, and opens it', async () => {
    const page = await openPage('/admin/places')
    await findRow('El Qusiya')
    await press('Add a center in Assiut')
    const form = await dialog('New center')
    await userEvent.type(form.getByLabelText('Arabic name'), 'أبنوب')
    await userEvent.type(form.getByLabelText('English name'), 'Abnub')
    await userEvent.click(form.getByRole('button', { name: 'Add center' }))
    await heading('Abnub', 2)
    expect(page.path()).toBe('/admin/places/91')
    expect(isChosen('Hidden')).toBe(true)
    expect(writes().map(({ body }) => body)).toEqual([{ governorate_id: 1, name_ar: 'أبنوب', name_en: 'Abnub', position: 4 }])
  })

  it('renames a governorate', async () => {
    await openPage('/admin/places')
    await findRow('El Qusiya')
    await press('Edit Minya')
    const form = await dialog('Edit governorate')
    const english = form.getByLabelText<HTMLInputElement>('English name')
    expect(english.value).toBe('Minya')
    await userEvent.type(english, ' 2')
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await screen.findByRole('region', { name: 'Minya 2 governorate' })
    expect(writes()).toMatchObject([{ method: 'PATCH', path: 'governorates', query: { id: 'eq.2' }, body: { name_ar: 'Minya', name_en: 'Minya 2' } }])
  })
})

describe('a center', () => {
  it('warns that merchants cannot register, unless nobody sees it yet', async () => {
    const warning = () => screen.queryByText('Without open areas, merchants can’t register here.')
    await openPage('/admin/places/2')
    await heading('Manfalut', 2)
    expect(warning()).toBeTruthy()
    await userEvent.click(row('Dairut'))
    await heading('Dairut', 2)
    expect(warning()).toBeNull()
    await userEvent.click(row('El Qusiya'))
    await heading('El Qusiya', 2)
    expect(warning()).toBeNull()
  })

  it('is renamed', async () => {
    await openPage('/admin/places/2')
    await heading('Manfalut', 2)
    await press('Edit Manfalut')
    const form = await dialog('Edit center')
    await userEvent.type(form.getByLabelText('English name'), ' City')
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await heading('Manfalut City', 2)
    expect(writes()).toMatchObject([{ method: 'PATCH', path: 'centers', query: { id: 'eq.2' }, body: { name_ar: 'Manfalut', name_en: 'Manfalut City' } }])
  })

  it('that is not there leads back to the list', async () => {
    await openPage('/admin/places/77')
    await findRow('El Qusiya')
    expect(await screen.findByText('Choose a center from the list.')).toBeTruthy()
  })

  it('is a page of its own on a phone, with a way back', async () => {
    screenSize.isWide = false
    const page = await openPage('/admin/places')
    expect(await screen.findByRole('button', { name: 'Add governorate' })).toBeTruthy()
    await userEvent.click(await findRow('El Qusiya'))
    await heading('El Qusiya', 1)
    expect(isChosen('Open')).toBe(true)
    await press('Back')
    await heading('Places', 1)
    expect(page.path()).toBe('/admin/places')
  })
})

describe('the status', () => {
  it('goes between hidden and coming soon at once', async () => {
    await openPage('/admin/places/3')
    await heading('Dairut', 2)
    await userEvent.click(status('Coming soon'))
    await waitFor(() => expect(row('Dairut').textContent).toContain('Coming soon'))
    expect(isChosen('Coming soon')).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(writes()).toMatchObject([{ path: 'centers', query: { id: 'eq.3' }, body: { status: 'coming_soon' } }])
  })

  it('opens a center only after asking, with what customers will find', async () => {
    places[0]!.centers[1]!.zones = [zone(21, 'El Balad'), zone(22, 'Closed one', { is_active: false })]
    // One of them is hidden everywhere.
    places[0]!.centers[1]!.center_sections = [1, 2, 3].map((section_id) => ({ section_id }))
    await openPage('/admin/places/2')
    await heading('Manfalut', 2)
    await userEvent.click(status('Open'))
    const sheet = await dialog('Open Manfalut to customers?')
    expect(sheet.getByText(/Open areas: 1\. Open sections: 2\./)).toBeTruthy()
    await userEvent.click(sheet.getByRole('button', { name: 'Back' }))
    await noDialog()
    expect(isChosen('Coming soon')).toBe(true)
    expect(writes()).toEqual([])

    await userEvent.click(status('Open'))
    await userEvent.click((await dialog('Open Manfalut to customers?')).getByRole('button', { name: 'Open center' }))
    await noDialog()
    expect(isChosen('Open')).toBe(true)
    expect(writes()).toMatchObject([{ path: 'centers', body: { status: 'active' } }])
  })

  it('closes a center only after asking', async () => {
    await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    await userEvent.click(status('Hidden'))
    const sheet = await dialog('Close El Qusiya to customers?')
    expect(writes()).toEqual([])
    await userEvent.click(sheet.getByRole('button', { name: 'Close center' }))
    await noDialog()
    expect(isChosen('Hidden')).toBe(true)
    expect(writes()).toMatchObject([{ path: 'centers', body: { status: 'hidden' } }])
  })

  it('stays as it was when the center has no open area', async () => {
    answer = () => refuse('center_needs_zone')
    await openPage('/admin/places/2')
    await heading('Manfalut', 2)
    await userEvent.click(status('Open'))
    const sheet = await dialog('Open Manfalut to customers?')
    await userEvent.click(sheet.getByRole('button', { name: 'Open center' }))
    await sheet.findByText('An open center needs at least one open area.')
    await userEvent.click(sheet.getByRole('button', { name: 'Back' }))
    await noDialog()
    expect(isChosen('Coming soon')).toBe(true)
  })
})

describe('the areas', () => {
  const item = (name: string) => screen.getByText(name).closest('li')?.textContent

  it('show their fee, their time, and which are closed', async () => {
    await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    expect(item('El Hamra')).toMatch(/EGP\s15/)
    expect(item('El Hamra')).toContain('About 10 min')
    expect(item('El Mahatta')).toMatch(/EGP\s20\.50/)
    expect(item('El Mahatta')).not.toContain('About')
    expect(item('Nazlet')).toContain('Closed')
    expect([isOn('El Hamra is open'), isOn('Nazlet is open')]).toEqual([true, false])
  })

  it('take a new one at the end', async () => {
    await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    await press('Add area')
    const form = await dialog('New area')
    await userEvent.type(form.getByLabelText('Arabic name'), 'الغربية')
    await userEvent.type(form.getByLabelText('English name'), 'El Gharbeya')
    await userEvent.type(form.getByLabelText('Delivery fee'), '20')
    await userEvent.type(form.getByLabelText('Delivery time'), '10')
    await userEvent.click(form.getByRole('button', { name: 'Add area' }))
    await screen.findByText('El Gharbeya')
    await noDialog()
    expect(writes().map(({ body }) => body)).toEqual([
      { center_id: 1, name_ar: 'الغربية', name_en: 'El Gharbeya', delivery_fee_cents: 2000, delivery_minutes: 10, position: 14 },
    ])
  })

  it('may be free, and without a time, but never without a fee', async () => {
    places[0]!.centers[2]!.zones = []
    await openPage('/admin/places/3')
    await screen.findByText('No areas yet')
    await press('Add area')
    const form = await dialog('New area')
    await userEvent.type(form.getByLabelText('Arabic name'), 'البلد')
    await userEvent.type(form.getByLabelText('English name'), 'El Balad')
    await userEvent.click(form.getByRole('button', { name: 'Add area' }))
    await form.findByText('Enter a valid amount, like 15 or 15.50.')
    expect(writes()).toEqual([])
    await userEvent.type(form.getByLabelText('Delivery fee'), '٠')
    await userEvent.click(form.getByRole('button', { name: 'Add area' }))
    await screen.findByText('El Balad')
    expect(writes().map(({ body }) => body)).toMatchObject([{ delivery_fee_cents: 0, delivery_minutes: null, position: 1 }])
  })

  it('are edited, and keep what was typed when it fails', async () => {
    answer = () => ({ status: 500, body: {} })
    await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    await press('Edit El Mahatta')
    const form = await dialog('Edit area')
    const [fee, time] = [form.getByLabelText<HTMLInputElement>('Delivery fee'), form.getByLabelText<HTMLInputElement>('Delivery time')]
    expect([fee.value, time.value]).toEqual(['20.50', ''])
    await userEvent.clear(fee)
    await userEvent.type(fee, '25')
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await form.findByText('We couldn’t connect. Check your connection and try again.')
    expect(fee.value).toBe('25')
    answer = null
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await noDialog()
    await waitFor(() => expect(item('El Mahatta')).toMatch(/EGP\s25/))
    expect(writes().at(-1)).toMatchObject({ method: 'PATCH', query: { id: 'eq.12' }, body: { delivery_fee_cents: 2500, delivery_minutes: null } })
  })

  it('open and close, except the last one of an open center', async () => {
    await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    await userEvent.click(toggle('Nazlet is open'))
    await waitFor(() => expect(isOn('Nazlet is open')).toBe(true))
    await waitFor(() => expect(row('El Qusiya').textContent).toContain('Open areas: 3'))
    expect(writes()).toMatchObject([{ path: 'zones', query: { id: 'eq.13' }, body: { is_active: true } }])
    answer = () => refuse('center_needs_zone')
    await userEvent.click(toggle('El Hamra is open'))
    await screen.findByText('An open center needs at least one open area.')
    await waitFor(() => expect(isOn('El Hamra is open')).toBe(true))
  })
})

describe('the other tabs', () => {
  it('are in the address', async () => {
    const page = await openPage('/admin/places/1')
    await heading('El Qusiya', 2)
    await userEvent.click(screen.getByRole('tab', { name: 'Limits' }))
    await screen.findByLabelText('Largest order value')
    expect(page.href()).toBe('/admin/places/1?tab=limits')
    expect(screen.queryByRole('button', { name: 'Add area' })).toBeNull()
    cleanup()
    await openPage('/admin/places/1?tab=sections')
    await screen.findByRole('switch', { name: 'Restaurants is open here' })
    cleanup()
    await openPage('/admin/places/1?tab=nothing')
    await screen.findByRole('button', { name: 'Add area' })
  })

  it('open and close a section, which goes back when it fails', async () => {
    await openPage('/admin/places/1?tab=sections')
    await screen.findByRole('switch', { name: 'Restaurants is open here' })
    // It is hidden from everybody.
    expect(screen.queryByText('Old section')).toBeNull()
    await userEvent.click(toggle('Pharmacies is open here'))
    await waitFor(() => expect(isOn('Pharmacies is open here')).toBe(true))
    await userEvent.click(toggle('Restaurants is open here'))
    await waitFor(() => expect(isOn('Restaurants is open here')).toBe(false))
    expect(writes()).toMatchObject([
      { method: 'POST', path: 'center_sections', body: { center_id: 1, section_id: 2 } },
      { method: 'DELETE', path: 'center_sections', query: { center_id: 'eq.1', section_id: 'eq.1' } },
    ])
    answer = () => ({ status: 500, body: {} })
    await userEvent.click(toggle('Pharmacies is open here'))
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    await waitFor(() => expect(isOn('Pharmacies is open here')).toBe(true))
  })

  it('save the limits', async () => {
    await openPage('/admin/places/1?tab=limits')
    const order = await screen.findByLabelText<HTMLInputElement>('Largest order value')
    const drivers = screen.getByLabelText<HTMLInputElement>('Open orders for each driver')
    const crafts = screen.getByLabelText<HTMLInputElement>('“Now” requests for each craftsman')
    expect([order.value, drivers.value, crafts.value]).toEqual(['1000', '2', '1'])
    await userEvent.clear(order)
    await userEvent.type(order, '1,500')
    await userEvent.clear(drivers)
    await press('Save')
    await screen.findByText('Enter a valid number.')
    expect(writes()).toEqual([])
    await userEvent.type(drivers, '3')
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()).toMatchObject([
      { path: 'centers', query: { id: 'eq.1' }, body: { max_order_cents: 150000, max_open_orders_per_driver: 3, max_open_now_jobs: 1 } },
    ])
  })
})
