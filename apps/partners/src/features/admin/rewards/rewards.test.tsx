// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, heading, openPage, press, type Reply, resize, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

type Rule = Record<string, unknown> & { id: number }
const rule = (id: number, kind: string, orders_count: number, reward_cents: number, more: object = {}): Rule => ({
  id, kind, orders_count, reward_cents, min_order_cents: 12_000, monthly_limit: null, starts_at: '2026-12-01T10:00:00+00:00', ends_at: null, is_active: true,
  ...more,
})
let rules: Rule[]
let reports: Record<string, object>
/** What the database answers to a write in the place of doing it. */
let answer: (() => Reply) | null
let isDown: string | null
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method, path }) => path === 'reward_rules' && method !== 'GET')

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T14:00:00Z') })
  screenSize.isWide = true
  answer = null
  isDown = null
  rules = [
    rule(1, 'monthly_orders', 10, 10_000), rule(2, 'lifetime_orders', 100, 50_000, { is_active: false }),
    rule(3, 'referral', 1, 1000, { min_order_cents: 5000, monthly_limit: 10, ends_at: '2026-12-31T22:00:00+00:00' }),
  ]
  reports = {
    '2026-12-01': {
      rules: [{ rule_id: 1, kind: 'monthly_orders', count: 12, cents: 120_000 }, { rule_id: 2, kind: 'lifetime_orders', count: 1, cents: 50_000 }],
      top: [{ customer_id: 'user-7', name: 'سارة محمد', cents: 61_000 }, { customer_id: 'user-8', name: 'كريم عادل', cents: 14_000 }],
    },
    '2026-11-01': { rules: [{ rule_id: 3, kind: 'referral', count: 2, cents: 2000 }], top: [{ customer_id: 'user-8', name: 'كريم عادل', cents: 2000 }] },
  }
  const stub = createStubClient(({ method, path, query, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } as Record<string, string> }
    if (path === isDown) return { status: 400, body: { code: 'P0001', message: 'nothing_like_it' } }
    if (path === 'platform_settings') return { body: { default_commission_bps: 1000, driver_fee_cents: 300 } }
    if (path === 'rpc/reward_report') return { body: reports[query.p_month!] ?? { rules: [], top: [] } }
    if (path !== 'reward_rules') return { body: [] }
    if (method === 'GET') return { body: rules }
    if (answer) return answer()
    const id = Number(query.id?.replace('eq.', '')) || 9
    if (method === 'PATCH') Object.assign(rules.find((one) => one.id === id)!, body)
    else rules.push({ ...(body as Rule), id })
    return { body: { id } }
  })
  mocks.client.current = stub.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ')
const open = async (search = '') => {
  const page = await openPage(`/admin/rewards${search}`)
  await screen.findByRole('form', { name: 'Orders in a month' })
  return page
}
const inside = (name: string) => within(screen.getByRole('form', { name }))
const field = (form: string, label: RegExp) => inside(form).getByLabelText<HTMLInputElement>(label)
async function fill(form: string, label: RegExp, value: string) {
  await userEvent.clear(field(form, label))
  if (value) await userEvent.type(field(form, label), value)
}
const save = (form: string) => userEvent.click(inside(form).getByRole('button', { name: 'Save' }))
const report = async (month: string) => (await heading(`Paid in ${month}`)).closest('section')!

describe('a rule', () => {
  it('shows what is stored, and only the fields of its kind', async () => {
    await open()
    await heading('Rewards', 1)
    const values = (form: string, labels: RegExp[]) => labels.map((label) => field(form, label).value)
    expect(values('Orders in a month', [/^Number of orders/, /^Reward/, /^Smallest order/, /^Until/])).toEqual(['10', '100', '120', ''])
    expect(values('Every so many orders', [/^Every/, /^Reward/, /^Smallest order/])).toEqual(['100', '500', '120'])
    expect(values('Invite code', [/^Reward/, /^Most invites/, /^Smallest order/, /^Until/])).toEqual(['10', '10', '50', '2026-12-31'])
    expect(inside('Orders in a month').queryByLabelText(/^Most invites/)).toBeNull()
    expect(inside('Invite code').queryByLabelText(/^Number of orders/)).toBeNull()
    const isOn = ['Orders in a month', 'Every so many orders'].map((form) => inside(form).getByRole('switch').getAttribute('aria-checked'))
    expect(isOn).toEqual(['true', 'false'])
  })

  it('says what it costs, as it is typed', async () => {
    await open()
    const note = async (text: string) => waitFor(() => expect(plain(screen.getByRole('form', { name: 'Orders in a month' }))).toContain(text))
    await note('An order of EGP 120 earns Laffa about EGP 15, and this rule costs up to EGP 10 per order.')
    await fill('Orders in a month', /^Number of orders/, '5')
    await note('An order of EGP 120 earns Laffa about EGP 15, and this rule costs up to EGP 20 per order.')
    await fill('Orders in a month', /^Number of orders/, '')
    await waitFor(() => expect(screen.getByRole('form', { name: 'Orders in a month' }).textContent).not.toContain('earns Laffa'))
    // A friend is paid for once, and not for each order.
    expect(screen.getByRole('form', { name: 'Invite code' }).textContent).not.toContain('earns Laffa')
  })

  it('is saved by itself', async () => {
    await open()
    await fill('Orders in a month', /^Reward/, '80')
    await fill('Invite code', /^Most invites/, '')
    await userEvent.click(inside('Invite code').getByRole('switch'))
    await save('Invite code')
    await screen.findByText('Saved.')
    expect(writes()).toMatchObject([{ method: 'PATCH', query: { id: 'eq.3' } }])
    expect(writes()[0]!.body).toEqual({
      orders_count: 1, reward_cents: 1000, min_order_cents: 5000, monthly_limit: null, starts_at: '2026-11-30T22:00:00.000Z',
      ends_at: '2026-12-31T22:00:00.000Z', is_active: false,
    })
    // What is typed in another one stays.
    expect(field('Orders in a month', /^Reward/).value).toBe('80')
  })

  it('with a mistake is not saved', async () => {
    await open()
    await fill('Orders in a month', /^Number of orders/, '0')
    await fill('Orders in a month', /^Smallest order/, '')
    await save('Orders in a month')
    await waitFor(() => expect(field('Orders in a month', /^Number of orders/).getAttribute('aria-invalid')).toBe('true'))
    expect(field('Orders in a month', /^Smallest order/).getAttribute('aria-invalid')).toBe('true')
    expect(writes()).toEqual([])
  })

  it('keeps what was typed when it is not saved, and when the window changes', async () => {
    answer = () => ({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    await open()
    await fill('Orders in a month', /^Reward/, '80')
    await save('Orders in a month')
    await screen.findByText('You’re not allowed to do this.')
    await resize(false)
    expect(field('Orders in a month', /^Reward/).value).toBe('80')
    expect(screen.queryByText('Saved.')).toBeNull()
  })

  it('follows what somebody else saved, but for what is typed here', async () => {
    await open()
    await fill('Orders in a month', /^Reward/, '80')
    rules[0]!.is_active = false
    rules[2]!.is_active = false
    await save('Invite code')
    await screen.findByText('Saved.')
    // The other card was read again too.
    await waitFor(() => expect(inside('Orders in a month').getByRole('switch').getAttribute('aria-checked')).toBe('false'))
    await save('Orders in a month')
    await waitFor(() => expect(writes()).toHaveLength(2))
    expect(writes()[1]!.body).toMatchObject({ reward_cents: 8000, is_active: false })
    // What was saved is not a change any more.
    rules[0]!.reward_cents = 9000
    await save('Invite code')
    await waitFor(() => expect(field('Orders in a month', /^Reward/).value).toBe('90'))
  })

  it('says when it starts, if that is still to come', async () => {
    rules[0]!.starts_at = '2026-12-31T22:00:00+00:00'
    await open()
    expect(field('Orders in a month', /^From/).value).toBe('2027-01-01')
    expect(inside('Invite code').queryByLabelText(/^From/)).toBeNull()
  })
})

describe('a new rule', () => {
  const add = async () => {
    await open()
    await press('New rule')
    return within(await screen.findByRole('dialog', { name: 'New rule' }))
  }

  it('is of one of the three kinds, and starts today', async () => {
    const sheet = await add()
    expect(sheet.getAllByRole('radio').map((one) => one.textContent)).toEqual(['Orders in a month', 'Every so many orders', 'Invite code'])
    expect(sheet.getByLabelText<HTMLInputElement>(/^From/).value).toBe('2026-12-26')
    expect(sheet.getByText('It pays by itself, next to the others. To change the numbers of a rule, edit its card.')).toBeTruthy()
    await userEvent.type(sheet.getByLabelText(/^Number of orders/), '20')
    await userEvent.type(sheet.getByLabelText(/^Reward/), '150')
    await userEvent.type(sheet.getByLabelText(/^Smallest order/), '120')
    await userEvent.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(writes()).toMatchObject([{ method: 'POST' }])
    expect(writes()[0]!.body).toEqual({
      kind: 'monthly_orders', orders_count: 20, reward_cents: 15_000, min_order_cents: 12_000, monthly_limit: null, starts_at: '2026-12-25T22:00:00.000Z',
      ends_at: null, is_active: true,
    })
    await waitFor(() => expect(screen.getAllByRole('form', { name: 'Orders in a month' })).toHaveLength(2))
  })

  it('is one press away on a phone, above the long page', async () => {
    screenSize.isWide = false
    await open()
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'New rule' })).toBeTruthy()
  })

  it('has the fields of the kind that is chosen', async () => {
    const sheet = await add()
    await userEvent.click(sheet.getByRole('radio', { name: 'Invite code' }))
    expect(sheet.queryByLabelText(/^Number of orders/)).toBeNull()
    await userEvent.type(sheet.getByLabelText(/^Most invites/), '5')
    await userEvent.type(sheet.getByLabelText(/^Reward/), '20')
    await userEvent.type(sheet.getByLabelText(/^Smallest order/), '0')
    await userEvent.click(sheet.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0]!.body).toMatchObject({ kind: 'referral', orders_count: 1, reward_cents: 2000, min_order_cents: 0, monthly_limit: 5 })
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('the report on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })
  const lines = async (month: string) => [...(await report(month)).querySelectorAll('[data-line]')].map(plain)

  it('says what this month cost, and who got the most', async () => {
    const page = await open()
    await waitFor(async () => expect(await lines('December')).toEqual([
      'Orders in a month, 12 timesEGP 1,200', 'Every so many orders, onceEGP 500', 'TotalEGP 1,700',
    ]))
    const top = (await heading('Customers who got the most')).closest('section')!
    expect([...top.querySelectorAll('li')].map(plain)).toEqual(['سارة محمدEGP 610', 'كريم عادلEGP 140'])
    await userEvent.click(within(top).getByRole('link', { name: 'سارة محمد' }))
    await waitFor(() => expect(page.path()).toBe('/admin/money/wallets/user-7'))
  })

  it('goes to another month, and keeps it in the address', async () => {
    const page = await open()
    await press('Month')
    await userEvent.click(within(await screen.findByRole('dialog')).getByText('November'))
    await waitFor(async () => expect(await lines('November')).toEqual(['Invite code, 2 timesEGP 20', 'TotalEGP 20']))
    expect(page.href()).toBe('/admin/rewards?month=2026-11')
  })

  it('says that nothing was paid', async () => {
    await open('?month=2026-08')
    expect((await report('August')).textContent).toContain('No rewards were paid this month.')
    expect(screen.queryByText('Customers who got the most')).toBeNull()
  })

  it('falls back to this month for one that cannot be', async () => {
    await open('?month=2027-05')
    await report('December')
  })
})

it('tells two rules of a kind apart in the report', async () => {
  rules.push(rule(4, 'monthly_orders', 20, 15_000))
  reports['2026-12-01'] = {
    rules: [{ rule_id: 1, kind: 'monthly_orders', count: 1, cents: 10_000 }, { rule_id: 4, kind: 'monthly_orders', count: 3, cents: 45_000 }], top: [],
  }
  await openPage('/admin/rewards')
  await waitFor(async () => expect(plain(await report('December'))).toContain('Orders in a month (EGP 100), once'))
  expect(plain(await report('December'))).toContain('Orders in a month (EGP 150), 3 times')
})

it('shows the rules when the report does not load, and the other way round', async () => {
  isDown = 'rpc/reward_report'
  await open()
  await screen.findByText('We couldn’t load this.')
  cleanup()
  isDown = 'reward_rules'
  await openPage('/admin/rewards')
  await screen.findByText('We couldn’t load this.')
  await report('December')
})

it('belongs to "More" on a phone', async () => {
  screenSize.isWide = false
  await openPage('/admin/more')
  await userEvent.click(within(await screen.findByRole('main')).getByRole('link', { name: 'Rewards' }))
  await screen.findByRole('form', { name: 'Orders in a month' })
  expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'More' }).getAttribute('aria-current')).toBe('page')
})
