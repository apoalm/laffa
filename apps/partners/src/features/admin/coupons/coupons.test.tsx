// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, type Reply, resize, row, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

type Row = Record<string, unknown> & { id: number }
const DAY = 86_400_000
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString()
const coupon = (id: number, code: string, more: object = {}): Row => ({
  id, code, discount_type: 'percent', percent: 20, amount_cents: null, max_discount_cents: 4000, min_order_cents: 10_000, starts_at: at(-2), ends_at: null,
  max_uses: null, max_uses_per_customer: 1, first_order_only: false, center_id: null, section_id: null, is_active: true, ...more,
})
const names = (id: number, en: string) => ({ id, name_ar: `${en} ar`, name_en: en })
const center = (id: number, en: string) => ({
  ...names(id, en), governorate_id: 1, status: 'active', position: id, max_order_cents: 1, max_open_orders_per_driver: 1, max_open_now_jobs: 1, zones: [], center_sections: [],
})
const section = (id: number, en: string, more: object = {}) => ({
  ...names(id, en), kind: 'products', color: 'teal', icon: 'pill', is_returnable: true, is_active: true, position: id, ...more,
})

let coupons: Row[]
let stats: object[]
/** What the database answers to a write in the place of doing it. */
let answer: (() => Reply) | null
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method, path }) => path === 'coupons' && method !== 'GET')

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  answer = null
  coupons = [
    coupon(1, 'LAFFA20', { max_uses: 100, ends_at: '2030-12-31T22:00:00+00:00' }),
    coupon(2, 'AHLAN', { discount_type: 'amount', percent: null, amount_cents: 2500, max_discount_cents: null, first_order_only: true }),
    coupon(3, 'SOON', { starts_at: at(2) }), coupon(4, 'EID2026', { ends_at: at(-1), max_discount_cents: null }), coupon(5, 'PAUSED', { is_active: false }),
  ]
  stats = [{ coupon_id: 1, uses: 34, cost_cents: 119_000, sales_cents: 680_000 }, { coupon_id: 2, uses: 112, cost_cents: 280_000, sales_cents: 900_000 }]
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } as Record<string, string> }
    if (path === 'sections') return { body: [section(1, 'Restaurants'), section(2, 'Home services', { kind: 'service' })] }
    if (path === 'governorates') return { body: [{ ...names(1, 'Assiut'), position: 1, centers: [center(1, 'El Qusiya'), center(2, 'Manfalut')] }] }
    if (path === 'rpc/coupon_stats') return { body: stats }
    if (path !== 'coupons') return { body: [] }
    if (method === 'GET') return { body: coupons }
    if (answer) return answer()
    const id = Number(query.id?.replace('eq.', '')) || 9
    if (method === 'PATCH') Object.assign(coupons.find((one) => one.id === id)!, body)
    else coupons.unshift({ ...(body as Row), id })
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

const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ')
const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label)
const fill = async (label: string | RegExp, value: string) => {
  await userEvent.clear(field(label))
  if (value) await userEvent.type(field(label), value)
}
async function choose(label: string, option: string) {
  await press(label)
  await userEvent.click(within(await screen.findByRole('dialog')).getByText(option))
}
const open = async (id: number | 'new') => {
  const page = await openPage(`/admin/coupons/${id}`)
  await screen.findByLabelText('Code')
  return page
}

describe('the list', () => {
  it('says what each coupon gives, how often it was used, and whether it runs', async () => {
    await openPage('/admin/coupons')
    await heading('Coupons', 1)
    expect(plain(await findRow('LAFFA20'))).toMatch(/Running.*20% off, up to EGP 40.*Used 34 of 100/)
    expect(plain(row('AHLAN'))).toMatch(/EGP 25 off.*First order only.*Used 112 times/)
    expect(row('SOON').textContent).toContain('Not started')
    expect(row('EID2026').textContent).toContain('Ended')
    expect(row('PAUSED').textContent).toContain('Off')
  })

  it('is empty at first', async () => {
    coupons = []
    await openPage('/admin/coupons')
    await screen.findByText('No coupons yet')
    expect(screen.getByRole('button', { name: 'New coupon' })).toBeTruthy()
  })

  it('belongs to "More" on a phone', async () => {
    screenSize.isWide = false
    const page = await openPage('/admin/more')
    // The navigation of a laptop has one too, which a phone does not show.
    await userEvent.click(within(await screen.findByRole('main')).getByRole('link', { name: 'Coupons' }))
    await findRow('LAFFA20')
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'More' }).getAttribute('aria-current')).toBe('page')
    await press('New coupon')
    await waitFor(() => expect(page.path()).toBe('/admin/coupons/new'))
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('a coupon on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('says what it cost, and keeps the code that somebody used', async () => {
    await open(1)
    const text = plain(document.body)
    for (const part of ['Used 34 of 100', 'Cost LaffaEGP 1,190', 'Sales of its ordersEGP 6,800']) expect(text).toContain(part)
    expect(field('Code').readOnly).toBe(true)
    expect(field('Discount').value).toBe('20')
    expect(field(/^Maximum discount/).value).toBe('40')
    expect(field(/^Until/).value).toBe('2030-12-31')
    await fill('Discount', '25')
    await press('Save')
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0]).toMatchObject({ method: 'PATCH', query: { id: 'eq.1' }, body: { code: 'LAFFA20', percent: 25, max_discount_cents: 4000, max_uses: 100 } })
  })

  it('may be new, with every rule', async () => {
    const page = await open('new')
    expect(field('Code').readOnly).toBe(false)
    expect(screen.queryByText('Cost Laffa')).toBeNull()
    await fill('Code', 'welcome10')
    await fill('Discount', '10')
    await fill(/^Maximum discount/, '30')
    await fill(/^Minimum order/, '50')
    await fill(/^Total uses/, '200')
    await fill('Per customer', '2')
    fireEvent.change(field('From'), { target: { value: '2026-12-01' } })
    fireEvent.change(field(/^Until/), { target: { value: '2026-12-31' } })
    await choose('Center', 'El Qusiya, Assiut')
    await press('Section')
    const sections = await screen.findByRole('dialog')
    // Coupons are for orders from stores.
    expect(within(sections).queryByText('Home services')).toBeNull()
    await userEvent.click(within(sections).getByText('Restaurants'))
    await userEvent.click(screen.getByRole('switch', { name: 'First order only' }))
    await press('Save')
    await waitFor(() => expect(page.path()).toBe(isWide ? '/admin/coupons/9' : '/admin/coupons'))
    expect(writes()).toMatchObject([{
      method: 'POST',
      body: {
        code: 'WELCOME10', discount_type: 'percent', percent: 10, amount_cents: null, max_discount_cents: 3000, min_order_cents: 5000, center_id: 1,
        section_id: 1, starts_at: '2026-11-30T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', max_uses: 200, max_uses_per_customer: 2,
        first_order_only: true, is_active: true,
      },
    }])
  })

  it('has a limit only for a percent', async () => {
    await open('new')
    await fill(/^Maximum discount/, '40')
    await userEvent.click(screen.getByRole('radio', { name: 'Amount' }))
    expect(screen.queryByLabelText(/^Maximum discount/)).toBeNull()
    await fill('Code', 'FIVE')
    await fill('Discount', '5')
    await press('Save')
    await waitFor(() => expect(writes()).toMatchObject([{ body: { discount_type: 'amount', amount_cents: 500, percent: null, max_discount_cents: null } }]))
  })

  it.each([
    ['is taken', { status: 409, body: { code: '23505', message: 'duplicate key value' } }, 'This code already exists.'],
    ['was used meanwhile', { status: 400, body: { code: 'P0001', message: 'coupon_used' } }, 'The coupon has been used, so its code can’t change.'],
  ])('says beside the code that it %s', async (_name, reply, text) => {
    answer = () => reply
    await open(3)
    await fill('Code', 'LAFFA20')
    await press('Save')
    await waitFor(() => expect(field('Code').getAttribute('aria-invalid')).toBe('true'))
    expect(document.getElementById(field('Code').getAttribute('aria-describedby') ?? '')?.textContent).toBe(text)
    await waitFor(() => expect(document.activeElement).toBe(field('Code')))
  })

  it('says what is wrong before it asks the database', async () => {
    await open('new')
    await press('Save')
    await screen.findByText('Enter a code of 3 to 20 English letters or numbers.')
    expect(field('Discount').getAttribute('aria-invalid')).toBe('true')
    expect(writes()).toEqual([])
  })

  it('is switched off without a word about the rest', async () => {
    await open(1)
    await userEvent.click(screen.getByRole('switch', { name: 'Coupon is on' }))
    await press('Save')
    await waitFor(() => expect(writes()).toMatchObject([{ body: { is_active: false } }]))
  })
})

it('keeps what is typed when the width changes', async () => {
  await open('new')
  await fill('Code', 'WELCOME')
  resize(false)
  expect(field('Code').value).toBe('WELCOME')
})
