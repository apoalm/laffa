// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, openPage, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createTill, people } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let till: ReturnType<typeof createTill>
const month = (name: string, sales_cents: number, balance_cents: number, more: object = {}) => ({
  store_id: name, merchant_id: people.merchant.id, name, orders_count: 62, sales_cents, commission_bps: 1000, commission_cents: sales_cents / 10, balance_cents, ...more,
})
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T14:00:00Z') })
  till = createTill()
  till.db.months = {
    '2026-11-01': [month('سوبر ماركت النور', 1_150_000, -115_000), month('مشويات التجربة', 840_000, -42_000), month('منظفات التجربة', 1_130_000, 26_000)],
    '2026-10-01': [month('مشويات التجربة', 100_000, -42_000, { commission_bps: 750, commission_cents: 7500 })],
  }
  mocks.client.current = till.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const totals = () => [...document.querySelectorAll('[data-total]')].map((one) => plain(one))

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows the last month that is over, what it brought, and who still owes', async () => {
    const page = await openPage('/admin/money/statements')
    await screen.findByText('سوبر ماركت النور')
    expect(totals()).toEqual(['SalesEGP 31,200', 'Laffa’s commissionEGP 3,120', 'Not paid yetEGP 1,570'])
    expect(screen.getByRole('radio', { name: 'Statements' }).getAttribute('aria-checked')).toBe('true')
    // The same numbers, as a table or as cards.
    const store = plain(screen.getByText('مشويات التجربة').closest(isWide ? 'tr' : 'li'))
    for (const text of ['62', 'EGP 8,400', '10%', 'EGP 840', '− EGP 420']) expect(store).toContain(text)
    await userEvent.click(screen.getByRole('link', { name: /مشويات التجربة/ }))
    await waitFor(() => expect(page.path()).toBe(`/admin/money/wallets/${String(people.merchant.id)}`))
  })

  it('goes to another month, and keeps it in the address', async () => {
    const page = await openPage('/admin/money/statements')
    await screen.findByText('سوبر ماركت النور')
    await userEvent.click(screen.getByRole('button', { name: 'Month' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByText('October'))
    await waitFor(() => expect(totals()).toEqual(['SalesEGP 1,000', 'Laffa’s commissionEGP 75', 'Not paid yetEGP 420']))
    expect(page.href()).toBe('/admin/money/statements?month=2026-10')
    expect(plain(document.body)).toContain('7.5%')
  })

  it('says that a month has none', async () => {
    await openPage('/admin/money/statements?month=2026-08')
    await screen.findByText('No statements for this month.')
    expect(totals()).toEqual([])
  })

  it('falls back to the last month for one that cannot be', async () => {
    await openPage('/admin/money/statements?month=2027-05')
    await screen.findByText('سوبر ماركت النور')
  })
})
