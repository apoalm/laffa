// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, refuse, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { entry } from '../../wallet/test-kit'
import { createTill, people, topup, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let till: ReturnType<typeof createTill>
beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  till = createTill()
  mocks.client.current = till.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const button = (name: string | RegExp) => screen.queryByRole('button', { name })
const dialog = (name: string) => screen.findByRole('dialog', { name })
const inside = (sheet: HTMLElement, name: string | RegExp) => userEvent.click(within(sheet).getByRole('button', { name }))
const names = () => screen.queryAllByRole('link').filter((link) => link.hasAttribute('data-money')).map((link) => plain(link.querySelector('bdi')))
const wallet = (who: keyof typeof people) => `/admin/money/wallets/${String(people[who].id)}`
const LOST = { status: 503, body: {} }

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows the transfers that wait, and counts them in the navigation', async () => {
    till.db.topups = [topup(1, 'driver'), topup(2, 'merchant', { amount_cents: 50_000, method: 'vodafone_cash' }), topup(3, 'driver', { status: 'approved' })]
    const page = await openPage('/admin/money')
    await waitFor(() => expect(names()).toEqual(['محمود سيد', 'مشويات التجربة']))
    expect(page.path()).toBe('/admin/money/topups')
    expect(plain(await findRow('مشويات التجربة'))).toContain('EGP 500')
    expect(plain(await findRow('مشويات التجربة'))).toContain('Merchant · El Qusiya')
    expect((await findRow('مشويات التجربة')).textContent).toContain('\u2068Vodafone Cash\u2069 · ')
    expect(screen.getByRole('radio', { name: 'Transfers 2' }).getAttribute('aria-checked')).toBe('true')
    const nav = within(screen.getByRole('navigation'))
    expect(nav.getByRole('link', { name: /^Money ?2 transfers to review$/ }).getAttribute('aria-current')).toBe('page')
  })

  it('approves a transfer after a question, and goes on', async () => {
    till.db.topups = [topup(1, 'driver'), topup(2, 'merchant'), topup(3, 'driver', { status: 'approved', amount_cents: 5000, method: 'vodafone_cash' })]
    till.db.balances.driver = 8700
    const page = await openPage(`/admin/money/topups/${uuid(1)}`)
    await screen.findByText('Amount they entered')
    await waitFor(() => expect(plain(document.body)).toContain('Balance nowEGP 87'))
    expect(screen.getByRole('button', { name: 'Enlarge the photo of the transfer' })).toBeTruthy()
    expect(plain(screen.getByText('Their last transfers').closest('section'))).toContain('EGP 50')
    expect(screen.getByRole('link', { name: /^Call محمود سيد$/ }).getAttribute('href')).toBe('tel:+201000000001')

    await press('Approve EGP\u00A0100')
    const asked = await dialog('Did the money arrive?')
    expect(plain(asked)).toContain('EGP 100 goes into the wallet of محمود سيد.')
    expect(till.writes()).toEqual([])
    await inside(asked, 'Yes, it arrived')
    await screen.findByText(/^EGP\s100 added to the wallet of/)
    await waitFor(() => expect(page.path()).toBe(isWide ? `/admin/money/topups/${uuid(2)}` : '/admin/money/topups'))
    expect(till.writes()).toEqual([{ path: 'rpc/review_topup', body: { p_topup_id: uuid(1), p_approve: true } }])
  })

  it('says that a first transfer has nothing to compare with', async () => {
    till.db.topups = [topup(1, 'driver')]
    await openPage(`/admin/money/topups/${uuid(1)}`)
    await screen.findByText('Their first transfer.')
  })

  it('rejects a transfer with a reason that the partner reads', async () => {
    till.db.topups = [topup(1, 'driver'), topup(2, 'driver')]
    await openPage(`/admin/money/topups/${uuid(1)}`)
    await screen.findByText('Amount they entered')
    await press('Reject')
    const sheet = await dialog('Why reject this transfer?')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'The transfer didn’t arrive' }))
    await inside(sheet, 'Reject transfer')
    await screen.findByText('Transfer rejected.')
    expect(till.writes()[0]?.body).toEqual({ p_topup_id: uuid(1), p_approve: false, p_reason: 'The transfer didn’t arrive' })
  })

  it('hears that another admin was faster', async () => {
    till.db.topups = [topup(1, 'driver')]
    await openPage(`/admin/money/topups/${uuid(1)}`)
    await screen.findByText('Amount they entered')
    till.db.topups[0]!.status = 'rejected'
    await press('Approve EGP\u00A0100')
    await inside(await dialog('Did the money arrive?'), 'Yes, it arrived')
    await waitFor(() => expect(screen.getAllByText('This transfer was already answered.').length).toBeGreaterThan(0))
    await waitFor(() => expect(button(/^Approve/)).toBeNull())
  })

  it('finds the wallets of those who owe, and of anybody by name or phone', async () => {
    till.db.balances = { driver: 31_200, merchant: -42_000, customer: 3000 }
    const page = await openPage('/admin/money/wallets')
    await waitFor(() => expect(names()).toEqual(['مشويات التجربة']))
    expect(plain(await findRow('مشويات التجربة'))).toContain('− EGP 420')
    expect(plain(await findRow('مشويات التجربة'))).toContain('Last transfer 3 Dec 2026')
    await userEvent.click(screen.getByRole('radio', { name: 'Laffa owes' }))
    await waitFor(() => expect(names()).toEqual(['محمود سيد']))
    expect(page.href()).toBe('/admin/money/wallets?side=credit')
    expect(plain(await findRow('محمود سيد'))).toContain('Never added money')
    // A search is among everybody, whatever list was open.
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by name or phone' }), 'منى')
    await waitFor(() => expect(names()).toEqual(['منى أحمد']))
    expect(page.href()).toContain('query=')
    await userEvent.click(await findRow('منى أحمد'))
    await waitFor(() => expect(page.path()).toBe(wallet('customer')))
    expect(page.href()).toContain('query=')
  })

  it('keeps the space between two names, however slowly they are typed', async () => {
    await openPage('/admin/money/wallets')
    const box = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search by name or phone' })
    await userEvent.type(box, 'محمود ')
    await waitFor(() => expect(names()).toEqual(['محمود سيد']))
    // Longer than the pause after which it is asked for.
    await new Promise((resolve) => setTimeout(resolve, 400))
    await userEvent.type(box, 'سيد')
    expect(box.value).toBe('محمود سيد')
    await waitFor(() => expect(names()).toEqual(['محمود سيد']))
  })

  it('compares with another transfer that waits too, and says if it cannot', async () => {
    till.db.topups = [topup(1, 'driver'), topup(2, 'driver')]
    await openPage(`/admin/money/topups/${uuid(1)}`)
    const last = await screen.findByText('Their last transfers')
    await waitFor(() => expect(plain(last.closest('section'))).toContain('In review'))
    expect(screen.queryByText('Their first transfer.')).toBeNull()
    cleanup()
    till.db.broken = ['topup_requests?profile_id', 'wallet_balances']
    await openPage(`/admin/money/topups/${uuid(1)}`)
    await screen.findByText('Amount they entered')
    // One for the transfers, and one in the place of the balance.
    await waitFor(() => expect(screen.getAllByText('We couldn’t load this.')).toHaveLength(2))
  })

  it('says that nobody was found', async () => {
    await openPage('/admin/money/wallets?query=xyz')
    await heading('Nobody has this name or number')
  })

  it('writes an entry once, also when the answer gets lost', async () => {
    till.db.balances.merchant = -42_000
    till.db.entries = [entry(1, 'commission', -42_000, { statement: { month: '2026-11-01', commission_bps: 1000, sales_cents: 420_000 } })]
    await openPage(wallet('merchant'))
    await screen.findByText('Owes Laffa')
    await press('Manual entry')
    const sheet = await dialog('Manual entry')
    await inside(sheet, 'Add')
    await within(sheet).findByText("Write a reason, 3 to 300 letters.")
    await userEvent.type(within(sheet).getByLabelText('Amount'), '50')
    await userEvent.type(within(sheet).getByLabelText('Reason. The owner of the wallet sees it'), 'تعويض')
    till.db.answer = () => LOST
    await inside(sheet, /^Add EGP\s50$/)
    await within(sheet).findByText('We couldn’t connect. Check your connection and try again.')
    // Another amount under the same name would be lost without a word.
    expect(within(sheet).getByLabelText<HTMLInputElement>('Amount').readOnly).toBe(true)
    // Another answer does not say what became of the first try.
    till.db.answer = () => refuse('not_allowed')
    await inside(sheet, /^Add EGP\s50$/)
    await within(sheet).findByText('You’re not allowed to do this.')
    expect(within(sheet).getByLabelText<HTMLInputElement>('Amount').readOnly).toBe(true)
    till.db.answer = null
    await inside(sheet, /^Add EGP\s50$/)
    await screen.findByText('Entry recorded.')
    const [first, , second] = till.writes()
    expect(first).toEqual(second)
    expect(first?.body).toMatchObject({ p_profile_id: people.merchant.id, p_amount_cents: 5000, p_reason: 'تعويض' })
    await waitFor(() => expect(plain(document.querySelector('[data-balance]'))).toContain('EGP 370'))
    expect(plain(document.body)).toContain('Recorded by Hoda')

    // The next one is another entry.
    await press('Manual entry')
    const again = await dialog('Manual entry')
    await userEvent.click(within(again).getByRole('radio', { name: 'Deduct' }))
    await userEvent.type(within(again).getByLabelText('Amount'), '10')
    await userEvent.type(within(again).getByLabelText('Reason. The owner of the wallet sees it'), 'غلطة')
    await inside(again, /^Deduct EGP\s10$/)
    await waitFor(() => expect(till.writes()).toHaveLength(4))
    expect(till.writes()[3]?.body.p_amount_cents).toBe(-1000)
    expect(till.writes()[3]?.body.p_request_id).not.toBe(first?.body.p_request_id)
  })

  it('records a payout of the whole balance or less', async () => {
    till.db.balances.driver = 31_200
    await openPage(wallet('driver'))
    await screen.findByText('Has with Laffa')
    await press('Record a payout')
    const sheet = await dialog('Did you send their balance?')
    const amount = within(sheet).getByLabelText<HTMLInputElement>('How much did you send?')
    expect(amount.value).toBe('312')
    await userEvent.clear(amount)
    await userEvent.type(amount, '313')
    await inside(sheet, 'Record payout')
    await within(sheet).findByText('The amount is more than the balance.')
    await userEvent.clear(amount)
    await userEvent.type(amount, '300')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Cash' }))
    await inside(sheet, 'Record payout')
    await screen.findByText('Payout recorded.')
    expect(till.writes()[0]).toMatchObject({ path: 'rpc/record_payout', body: { p_amount_cents: 30_000, p_method: 'cash', p_profile_id: people.driver.id } })
    await waitFor(() => expect(plain(document.querySelector('[data-balance]'))).toContain('EGP 12'))
  })

  it.each([['merchant', -100], ['merchant', 0], ['customer', 5000]] as const)('pays nothing out to a %s with %d', async (who, cents) => {
    till.db.balances[who] = cents
    await openPage(wallet(who))
    await screen.findByRole('button', { name: 'Manual entry' })
    expect(button('Record a payout')).toBeNull()
  })

  it('says why a customer cannot owe', async () => {
    till.db.answer = () => refuse('balance_too_low')
    await openPage(wallet('customer'))
    await screen.findByRole('button', { name: 'Manual entry' })
    await press('Manual entry')
    const sheet = await dialog('Manual entry')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Deduct' }))
    await userEvent.type(within(sheet).getByLabelText('Amount'), '10')
    await userEvent.type(within(sheet).getByLabelText('Reason. The owner of the wallet sees it'), 'غلطة')
    await inside(sheet, /^Deduct EGP\s10$/)
    await within(sheet).findByText('The amount is more than the balance.')
    // It is an answer, so the amount can be changed.
    expect(within(sheet).getByLabelText<HTMLInputElement>('Amount').readOnly).toBe(false)
  })
})

it('keeps the places among the rest on a phone, where the money has their room', async () => {
  screenSize.isWide = false
  await openPage('/admin/more')
  await heading('More', 1)
  const nav = within(screen.getByRole('navigation'))
  const shown = nav.getAllByRole('link').filter((link) => !link.closest('li')?.className.includes('max-lg:hidden')).map((link) => link.textContent)
  expect(shown).toEqual(['Orders', 'Registrations', 'Money', 'More'])
  expect(within(screen.getByRole('main')).getByRole('link', { name: 'Places' }).getAttribute('href')).toBe('/admin/places')
})
