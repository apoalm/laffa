// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, type Reply, row, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const headers = (name: string, value: string): Record<string, string> => ({ [name]: value })
const names = (id: number, en: string) => ({ id, name_ar: `${en} ar`, name_en: en })
type Row = Record<string, unknown> & { id: number; position: number }
const DAY = 86_400_000
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString()
const banner = (id: number, title: string, more: object = {}): Row => ({
  id, title_ar: `${title} ar`, title_en: title, subtitle_ar: null, subtitle_en: null, badge_ar: null, badge_en: null, button_ar: null, button_en: null,
  color: 'teal', icon: 'pill', image_path: null, target: 'section', store_id: null, section_id: 1, coupon_id: null, center_id: null,
  starts_at: at(-2), ends_at: null, is_active: true, position: id, ...more,
})
const coupon = (id: number, code: string, center_id: number | null, ends_at: string | null = null) => ({
  id, code, center_id, ends_at, is_active: true, starts_at: at(-2),
})
const center = (id: number, en: string) => ({
  ...names(id, en), governorate_id: 1, status: 'active', position: id, max_order_cents: 1, max_open_orders_per_driver: 1, max_open_now_jobs: 1, zones: [], center_sections: [],
})
const section = (id: number, en: string, is_active = true) => ({
  ...names(id, en), kind: 'products', color: 'teal', icon: 'pill', is_returnable: true, is_active, position: id,
})

/** The database, as far as these pages know it. */
let banners: Row[]
let stores: object[]
let coupons: object[]
/** What it answers to a write in the place of doing it. */
let answer: (() => Reply) | null
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method, path }) => path === 'rpc/reorder' || (path === 'banners' && method !== 'GET'))

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:preview'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  screenSize.isWide = true
  answer = null
  stores = [{ id: 's-1', name: 'Grill House', center_id: 2, merchant: { status: 'active' } }, { id: 's-2', name: 'Pharma', center_id: 1, merchant: { status: 'active' } }]
  coupons = [coupon(1, 'LAFFA20', 2), coupon(2, 'EID2026', null, at(-1))]
  banners = [
    banner(1, 'All pharmacies', { subtitle_ar: 'سطر', subtitle_en: 'In one place', center_id: 1, ends_at: '2030-12-31T22:00:00+00:00' }),
    banner(2, 'New year', { starts_at: '2030-01-01T09:00:00+00:00', color: 'yellow' }),
    banner(3, 'Paused one', { is_active: false }),
    banner(4, 'Old one', { ends_at: at(-1) }),
  ]
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: headers('content-range', '*/0') }
    if (path === '/functions/v1/upload-media') return { body: { path: 'banner_image/new.webp' }, headers: headers('content-type', 'application/json') }
    if (path === 'stores') return { body: stores }
    if (path === 'coupons') return { body: coupons }
    if (path === 'rpc/coupon_stats') return { body: [] }
    if (path === 'sections') return { body: [section(1, 'Pharmacies'), section(2, 'Restaurants'), section(3, 'Hidden one', false)] }
    if (path === 'governorates') return { body: [{ ...names(1, 'Assiut'), position: 1, centers: [center(1, 'El Qusiya'), center(2, 'Manfalut')] }] }
    if (method === 'GET') return { body: [...banners].sort((a, b) => a.position - b.position) }
    if (answer) return answer()
    if (path === 'rpc/reorder') {
      for (const one of banners) one.position = (body as { p_ids: number[] }).p_ids.indexOf(one.id) + 1
      return { status: 204 }
    }
    const id = Number(query.id?.replace('eq.', '')) || 9
    if (method === 'DELETE') banners = banners.filter((one) => one.id !== id)
    else if (method === 'PATCH') Object.assign(banners.find((one) => one.id === id)!, body)
    else banners.push({ ...(body as Row), id })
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

const radio = (name: string) => screen.getByRole('radio', { name })
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
const preview = () => screen.getByTestId('banner-preview')
async function choose(label: string, option: string) {
  await press(label)
  await userEvent.click(within(await screen.findByRole('dialog')).getByText(option))
}
const open = async (id: number | 'new') => {
  const page = await openPage(`/admin/banners/${id}`)
  await heading(id === 'new' ? 'New banner' : 'Banner', 2)
  return page
}
async function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    await userEvent.clear(field(label))
    await userEvent.type(field(label), value)
  }
}
const texts = (tab: string) => userEvent.click(screen.getByRole('tab', { name: tab }))

describe('the list', () => {
  it('says what happens with each banner, where and until when', async () => {
    await openPage('/admin/banners')
    await heading('Banners', 1)
    expect((await findRow('All pharmacies')).textContent).toMatch(/Running.*El Qusiya, Until 31 Dec 2030/)
    expect(row('New year').textContent).toMatch(/Starts 1 Jan 2030.*Every center/)
    expect(row('Paused one').textContent).toContain('Off')
    expect(row('Old one').textContent).toContain('Ended')
    expect(screen.getByText('Choose a banner from the list.')).toBeTruthy()
  })

  it('says that customers see no slider without a banner', async () => {
    banners = []
    await openPage('/admin/banners')
    await screen.findByText('No banners yet')
    expect(screen.queryByText('Choose a banner from the list.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add banner' })).toBeTruthy()
  })

  it('belongs to "More" on a phone', async () => {
    screenSize.isWide = false
    const page = await openPage('/admin/banners')
    await findRow('New year')
    const nav = within(screen.getByRole('navigation'))
    expect(nav.getByRole('link', { name: 'More' }).getAttribute('aria-current')).toBe('page')
    await press('Back')
    await heading('More', 1)
    expect(page.path()).toBe('/admin/more')
  })
})

describe('the preview', () => {
  it('follows every field, in the language of the open tab', async () => {
    await open(1)
    expect(preview().textContent).toContain('All pharmacies ar')
    expect([preview().dir, preview().lang]).toEqual(['rtl', 'ar'])
    await texts('English text')
    expect([preview().dir, preview().lang]).toEqual(['ltr', 'en'])
    await fill({ Title: 'Everything', 'Line under it': 'At home', Badge: 'New', Button: 'Look' })
    for (const text of ['Everything', 'At home', 'New', 'Look']) expect(within(preview()).getByText(text)).toBeTruthy()
    const before = preview().innerHTML
    await userEvent.click(radio('Navy'))
    expect(preview().innerHTML).toContain('bg-navy-800')
    await userEvent.click(radio('leaf'))
    expect(preview().innerHTML).not.toBe(before)
    expect(writes()).toEqual([])
  })
})

describe('a new banner', () => {
  it('for a store shows where the store is, on whole days of Cairo', async () => {
    const page = await open('new')
    await fill({ Title: 'مشويات' })
    await texts('English text')
    await fill({ Title: 'Grill' })
    await userEvent.click(radio('soup'))
    await choose('Store', 'Grill House')
    // The customers of other centers could not order from it.
    expect(within(screen.getByRole('button', { name: 'Shows in' })).getByText('Manfalut, Assiut')).toBeTruthy()
    fireEvent.change(field('From'), { target: { value: '2026-12-24' } })
    fireEvent.change(field('Until'), { target: { value: '2026-12-31' } })
    await press('Save')
    await screen.findByText('Saved.')
    await waitFor(() => expect(page.path()).toBe('/admin/banners/9'))
    expect(writes().map(({ body }) => body)).toEqual([
      {
        title_ar: 'مشويات', title_en: 'Grill', subtitle_ar: null, subtitle_en: null, badge_ar: null, badge_en: null, button_ar: null, button_en: null,
        color: 'yellow', icon: 'soup', image_path: null, target: 'store', store_id: 's-1', section_id: null, coupon_id: null, center_id: 2,
        starts_at: '2026-12-23T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', is_active: true, position: 5,
      },
    ])
  })

  it('opens the tab of the language that is missing', async () => {
    await open('new')
    await fill({ Title: 'مشويات', Badge: 'جديد' })
    await userEvent.click(radio('soup'))
    await choose('Store', 'Grill House')
    await press('Save')
    await screen.findByText('Fill in both languages, or leave both empty.')
    expect(screen.getByRole('tab', { name: 'English text' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('This field is required, up to 80 letters.')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(field('Title')))
    expect(writes()).toEqual([])
  })

  it('can open a section while there is no store', async () => {
    stores = []
    await open('new')
    await screen.findByText('No approved stores yet.')
    await userEvent.click(radio('A section'))
    expect(screen.queryByText('No approved stores yet.')).toBeNull()
    await press('Section')
    const offered = within(screen.getByRole('dialog')).getAllByRole('radio').map((one) => one.closest('label')?.textContent)
    expect(offered).toEqual(['Pharmacies', 'Restaurants'])
    await userEvent.click(screen.getByText('Restaurants'))
    await fill({ Title: 'أ' })
    await texts('English text')
    await fill({ Title: 'A' })
    await userEvent.click(radio('soup'))
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()[0]?.body).toMatchObject({ target: 'section', store_id: null, section_id: 2, center_id: null, ends_at: null })
  })

  it('can open a coupon, for the customers who may use it', async () => {
    await open('new')
    await fill({ Title: 'أ' })
    await texts('English text')
    await fill({ Title: 'A' })
    await userEvent.click(radio('soup'))
    await userEvent.click(radio('Coupon'))
    expect(screen.getByText('Customers see the code and its terms from the banner.')).toBeTruthy()
    await press('Save')
    await screen.findByText('Choose from the list.', { selector: '[role=alert]' })
    expect(writes()).toEqual([])
    await press('Coupon')
    const offered = within(screen.getByRole('dialog')).getAllByRole('radio').map((one) => one.closest('label')?.textContent)
    // One that ended helps nobody.
    expect(offered).toEqual(['LAFFA20'])
    await userEvent.click(screen.getByText('LAFFA20'))
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()[0]?.body).toMatchObject({ target: 'coupon', coupon_id: 1, store_id: null, section_id: null, center_id: 2 })
  })

  it('cannot end before it starts', async () => {
    await open('new')
    fireEvent.change(field('From'), { target: { value: '2026-12-24' } })
    fireEvent.change(field('Until'), { target: { value: '2026-12-23' } })
    await press('Save')
    await screen.findByText('The end date must be after the start date.')
  })
})

describe('a banner', () => {
  it('has either a photo or an icon', async () => {
    await open(1)
    await userEvent.click(radio('Photo'))
    expect(screen.queryByRole('radio', { name: 'leaf' })).toBeNull()
    await press('Save')
    await screen.findByText('Upload the required photos.')
    await userEvent.upload(screen.getByLabelText(/^Banner photo/), new File(['x'], 'x.jpg', { type: 'image/jpeg' }))
    await screen.findByText('Uploaded')
    expect(preview().querySelector('img')?.getAttribute('src')).toBe('blob:preview')
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes().at(-1)?.body).toMatchObject({ icon: null, image_path: 'banner_image/new.webp' })
    cleanup()
    toast.dismiss()

    // Later, the photo comes from where it is stored.
    await open(1)
    expect(preview().querySelector('img')?.getAttribute('src')).toBe('https://cdn.laffa.test/banner_image/new.webp')
    await userEvent.click(radio('Icon'))
    await userEvent.click(radio('leaf'))
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes().at(-1)?.body).toMatchObject({ icon: 'leaf', image_path: null })
  })

  it('is turned off, and says so in the list', async () => {
    await open(1)
    await userEvent.click(screen.getByRole('switch', { name: 'On' }))
    await press('Save')
    await screen.findByText('Saved.')
    expect(writes()).toMatchObject([{ method: 'PATCH', query: { id: 'eq.1' }, body: { is_active: false, section_id: 1, center_id: 1, ends_at: '2030-12-31T22:00:00.000Z' } }])
    await waitFor(() => expect(row('All pharmacies').textContent).toContain('Off'))
  })

  it('moves in the order', async () => {
    await open(1)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Move All pharmacies up' }).disabled).toBe(true)
    await press('Move All pharmacies down')
    await waitFor(() => expect(writes().map(({ body }) => body)).toEqual([{ p_list: 'banners', p_ids: [2, 1, 3, 4] }]))
  })

  it('is deleted only after asking', async () => {
    const page = await open(3)
    await press('Delete banner')
    const dialog = within(await screen.findByRole('dialog', { name: 'Delete this banner?' }))
    await userEvent.click(dialog.getByRole('button', { name: 'Back' }))
    expect(writes()).toEqual([])
    await press('Delete banner')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete banner' }))
    await screen.findByText('Banner deleted.')
    expect(page.path()).toBe('/admin/banners')
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Paused one/ })).toBeNull())
    expect(writes()).toMatchObject([{ method: 'DELETE', query: { id: 'eq.3' } }])
  })

  it('stays when it could not be deleted', async () => {
    answer = () => ({ status: 500, body: {} })
    await open(3)
    await press('Delete banner')
    const dialog = within(await screen.findByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: 'Delete banner' }))
    await dialog.findByText('We couldn’t connect. Check your connection and try again.')
  })

  it('on a phone has the switch in the header, and everything else below', async () => {
    screenSize.isWide = false
    await openPage('/admin/banners/1')
    await heading('Banner', 1)
    expect(within(screen.getByRole('banner')).getByRole('switch', { name: 'On' })).toBeTruthy()
    for (const name of ['Save', 'Delete banner', 'Move All pharmacies down']) expect(screen.getByRole('button', { name })).toBeTruthy()
  })
})
