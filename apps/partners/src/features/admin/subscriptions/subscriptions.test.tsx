// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, refuse, type Reply, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

type Row = Record<string, unknown>
const uuid = (n: number) => `00000000-0000-4000-a000-${String(n).padStart(12, '0')}`
const PLUMBER = { name_ar: 'سباك', name_en: 'Plumber' }
/** A subscription of the list. It is the 23rd of March 2027, and it ends after the 25th. */
const one = (n: number, name: string, more: Row = {}) => ({
  craftsman_id: uuid(n), name, phone: '+201000000007', center_ar: 'القوصية', center_en: 'El Qusiya', trades: [PLUMBER, { name_ar: 'تكييف', name_en: 'AC repair' }],
  status: 'active', ends_at: '2027-03-25T22:00:00Z', renews: true, balance_cents: 4000, ...more,
})
const PERIODS = [
  { id: 1, kind: 'free', starts_on: '2026-12-26', ends_on: '2027-02-25', amount_cents: null, by: null }, { id: 2, kind: 'paid', starts_on: '2027-02-26', ends_on: '2027-03-25', amount_cents: 10_000, by: null },
]
let db: { price: number | null; counts: Row; lists: Record<string, Row[]>; balance: number; periods: Row[]; answer: (() => Reply) | null }
let calls: ReturnType<typeof createStubClient>['calls']
const all = () => Object.values(db.lists).flat()

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-03-23T10:00:00Z') })
  screenSize.isWide = true
  db = {
    price: 10_000, counts: { follow: 2, running: 14, free: 6, stopped: 3, unpriced: 0 }, balance: 4000, periods: [...PERIODS], answer: null,
    lists: { follow: [one(1, 'محمد'), one(2, 'سيد', { status: 'expired', ends_at: '2027-03-21T22:00:00Z', balance_cents: 0, trades: [PLUMBER] })], running: [one(3, 'عمر', { ends_at: '2027-04-10T22:00:00Z' })], free: [], stopped: [] },
  }
  const stub = createStubClient(({ method, path, query, body }) => {
    if (method === 'HEAD') return { headers: { 'content-range': '*/0' } }
    if (path === 'rpc/subscription_counts') return { body: [db.counts] }
    if (path === 'rpc/list_subscriptions') return { body: db.lists[(body as { p_group: string }).p_group] ?? [] }
    if (path === 'platform_settings') return { body: { subscription_cents: db.price, merchant_response_minutes: 10, driver_accept_minutes: 10, craftsman_accept_minutes: 30 } }
    if (path === 'wallet_balances') return { body: { balance_cents: db.balance } }
    if (path === 'craftsmen') {
      const found = all().find(({ craftsman_id }) => query.profile_id === `eq.${String(craftsman_id)}`)
      return { body: found ? [{
        profile: { full_name: found.name, phone: found.phone }, center: { id: 7, name_ar: 'القوصية', name_en: 'El Qusiya' },
        trades: [{ trade: { id: 3, ...PLUMBER } }], subscription: { status: found.status, ends_at: found.ends_at, renews: found.renews }, periods: db.periods,
      }] : [] }
    }
    if (path === 'rpc/extend_subscription') {
      const answer = db.answer?.()
      if (answer) return answer
      const { p_craftsman_id, p_until } = body as { p_craftsman_id: string; p_until: string }
      Object.assign(all().find(({ craftsman_id }) => craftsman_id === p_craftsman_id)!, { ends_at: p_until, status: 'active' })
      db.periods.push({ id: 3, kind: 'extended', starts_on: '2027-03-26', ends_on: '2027-04-25', amount_cents: null, by: { full_name: 'Hoda' } })
      return { status: 204 }
    }
    return { body: [] }
  })
  mocks.client.current = stub.client
  calls = stub.calls
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const facts = () => Object.fromEntries([...document.querySelectorAll('dl > div')].map((line) => [plain(line.querySelector('dt')), plain(line.querySelector('dd'))]))
const open = async (n: number) => {
  const page = await openPage(`/admin/subscriptions/${uuid(n)}`)
  await screen.findByText('Periods')
  return page
}
const extended = () => calls.filter(({ path }) => path === 'rpc/extend_subscription').map(({ body }) => body)
const notes = () => screen.queryAllByRole('note').map(plain)

describe('more time', () => {
  const field = async () => {
    await press('Extend')
    return (await screen.findByLabelText<HTMLInputElement>('Last day'))
  }

  it('starts from today for a free period that ended long ago without a price', async () => {
    db.price = null
    db.lists.follow = [one(1, 'محمد', { status: 'trial', ends_at: '2027-02-10T22:00:00Z' })]
    await open(1)
    const input = await field()
    expect([input.value, input.min, input.max]).toEqual(['2027-04-23', '2027-03-23', '2028-03-22'])
    await press('Extend to 23 Apr')
    await waitFor(() => expect(extended()).toEqual([{ p_craftsman_id: uuid(1), p_until: '2027-04-23T22:00:00.000Z' }]))
  })

  it('never gets shorter, nor longer than a year', async () => {
    db.lists.follow = [one(1, 'محمد', { ends_at: '2028-03-10T22:00:00Z' })]
    await open(1)
    const input = await field()
    expect([input.value, input.min, input.max]).toEqual(['2028-03-22', '2028-03-10', '2028-03-22'])
  })
})

describe('the way there', () => {
  it('stands right under the trades in the navigation, with how many need somebody', async () => {
    await openPage('/admin/subscriptions')
    const nav = within(screen.getByRole('navigation'))
    const link = await nav.findByRole('link', { name: /^Subscriptions ?2 subscriptions to follow up$/ })
    expect(link.getAttribute('aria-current')).toBe('page')
    const names = nav.getAllByRole('link').map((one) => one.getAttribute('href'))
    expect(names[names.indexOf('/admin/sections') + 1]).toBe('/admin/subscriptions')
  })

  it('is in "More" on a phone, in the same place, and counts there too', async () => {
    screenSize.isWide = false
    await openPage('/admin/more')
    expect(await screen.findByRole('link', { name: /^More ?2 subscriptions to follow up$/ })).toBeTruthy()
    const links = within(screen.getByRole('main')).getAllByRole('link')
    const names = links.map((one) => one.getAttribute('href'))
    expect(names[names.indexOf('/admin/sections') + 1]).toBe('/admin/subscriptions')
    expect(links[names.indexOf('/admin/subscriptions')]!.textContent).toContain('2 subscriptions to follow up')
  })

  it('has nothing to do with the money', async () => {
    await openPage('/admin/money')
    await heading('Money', 1)
    expect(within(screen.getByRole('main')).queryByText(/subscription/i)).toBeNull()
  })
})

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('begins with those that need somebody', async () => {
    const page = await openPage('/admin/subscriptions')
    await heading('Subscriptions', 1)
    expect(plain(await findRow('محمد'))).toMatch(/^محمد ?Ends in 3 days ?Plumber, AC repair · has EGP 40$/)
    expect(plain(await findRow('سيد'))).toMatch(/^سيد ?Stopped yesterday ?Plumber · has EGP 0$/)
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Follow up 2', 'Running 14', 'Free 6', 'Stopped 3'])
    await userEvent.click(screen.getByRole('radio', { name: 'Running 14' }))
    expect(plain(await findRow('عمر'))).toContain('Ends in 19 days')
    expect(page.href()).toBe('/admin/subscriptions?tab=running')
    await userEvent.click(screen.getByRole('radio', { name: 'Free 6' }))
    await screen.findByText('Nobody is here')
  })

  it('says what will happen, and what happened', async () => {
    await open(1)
    await waitFor(() => expect(notes()).toContain('EGP 60 short, so it stops on 26 Mar without more money.'))
    expect(facts()).toMatchObject({ 'Running until': '25 Mar 2027', 'Pays each month': 'EGP 100', 'Automatic renewal': 'On', Trades: 'Plumber', Center: 'El Qusiya', '26 Feb to 25 Mar': 'EGP 100', '26 Dec 2026 to 25 Feb': 'Free' })
    expect(screen.getByRole('link', { name: /^EGP.40$/ }).getAttribute('href')).toBe(`/admin/money/wallets/${uuid(1)}`)
    expect(screen.getByRole('link', { name: 'Their registration' }).getAttribute('href')).toContain(`/admin/partners/${uuid(1)}`)
    expect(screen.getByRole('link', { name: 'Call محمد' }).getAttribute('href')).toBe('tel:+201000000007')
  })

  it('has no warning for whoever has enough', async () => {
    db.balance = 10_000
    await open(1)
    await waitFor(() => expect(facts()).toMatchObject({ Balance: 'EGP 100' }))
    expect(notes()).toEqual([])
  })

  it('says who turned the renewal off', async () => {
    db.lists.stopped = [one(4, 'كريم', { status: 'expired', ends_at: '2027-02-28T22:00:00Z', renews: false })]
    await open(4)
    expect(notes()).toEqual(['They turned renewal off, so nothing is taken until they turn it on.'])
    expect(facts()).toMatchObject({ 'Stopped since': '1 Mar 2027', 'Automatic renewal': 'Off' })
  })

  it('gives more time, and takes no money', async () => {
    await open(1)
    await press('Extend')
    const sheet = within(await screen.findByRole('dialog', { name: 'Extend until when?' }))
    expect(sheet.getByText('Nothing is taken from them, and renewal starts after this date.')).toBeTruthy()
    const field = sheet.getByLabelText<HTMLInputElement>('Last day')
    // A month more than they have.
    expect(field.value).toBe('2027-04-25')
    fireEvent.change(field, { target: { value: '' } })
    await userEvent.click(sheet.getByRole('button', { name: /^Extend/ }))
    await sheet.findByText('Choose a valid date.')
    fireEvent.change(field, { target: { value: '2027-04-25' } })
    await userEvent.click(sheet.getByRole('button', { name: 'Extend to 25 Apr' }))
    await screen.findByText('Extended to 25 Apr.')
    // The first moment after that day in Cairo.
    expect(extended()).toEqual([{ p_craftsman_id: uuid(1), p_until: '2027-04-25T22:00:00.000Z' }])
    await waitFor(() => expect(facts()).toMatchObject({ 'Running until': '25 Apr 2027', '26 Mar to 25 Apr': 'Extended by Hoda', Balance: 'EGP 40' }))
  })

  it('says at the date what the database refused', async () => {
    db.answer = () => refuse('date_invalid')
    await open(1)
    await press('Extend')
    const sheet = within(await screen.findByRole('dialog', { name: 'Extend until when?' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Extend to 25 Apr' }))
    await sheet.findByText('Choose a valid date.')
  })
})

describe('without a price', () => {
  beforeEach(() => {
    db.price = null
    db.counts.unpriced = 4
    db.lists.follow = [one(5, 'هاني', { status: 'trial', ends_at: '2027-03-20T22:00:00Z' })]
  })

  it('asks the admin to set one, and says that nobody stops until then', async () => {
    await openPage('/admin/subscriptions')
    await waitFor(() => expect(notes()[0]).toMatch(/^Set the subscription price ?The free period of 4 craftsmen is over or about to end/))
    expect(screen.getByRole('link', { name: 'Open settings' }).getAttribute('href')).toBe('/admin/settings')
    expect(plain(await findRow('هاني'))).toContain('Free, no price yet')
  })

  it('has no end and no price for one of them', async () => {
    await open(5)
    expect(facts()).not.toHaveProperty('Pays each month')
    expect(facts()).not.toHaveProperty('Stopped since')
    // Only the word above the list, which is for all of them.
    expect(notes().filter((note) => !note?.startsWith('Set the subscription price'))).toEqual([])
    expect(screen.getAllByText('Free, no price yet').length).toBeGreaterThan(0)
  })
})

it('is not there for somebody who is no craftsman', async () => {
  await openPage(`/admin/subscriptions/${uuid(99)}`)
  await screen.findByText('This partner doesn’t exist.')
})
