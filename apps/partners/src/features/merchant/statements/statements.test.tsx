// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, heading, openPage, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { statement } from '../../wallet/test-kit'
import { createStore } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let store: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T14:00:00Z') })
  store = createStore()
  mocks.client.current = store.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const months = () => screen.getAllByRole('link').filter((link) => link.hasAttribute('data-month')).map((link) => plain(link))
const facts = () => [...document.querySelectorAll('dl > div')].map((one) => plain(one))
const sold = (n: number) => ({ id: `o${n}`, number: 1000 + n, items_total_cents: 25_200, delivered_at: '2026-11-29T12:00:00Z' })

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('lists the months, and starts with the one that runs', async () => {
    store.wallet.sales = { orders_count: 38, sales_cents: 520_000, commission_bps: 1000, commission_cents: 52_000 }
    store.wallet.statements = [statement('2026-11', 62, 840_000), statement('2025-12', 1, 10_000)]
    await openPage('/merchant/store/wallet')
    await heading('Statements')
    await waitFor(() => expect(months()).toEqual([
      'December so far38 orders, EGP 5,200 in salesEGP 520',
      'November62 orders, EGP 8,400 in salesEGP 840',
      'December 20251 order, EGP 100 in salesEGP 10',
    ]))
    expect(screen.getByRole('link', { name: /^November/ }).getAttribute('href')).toBe('/merchant/store/statements/2026-11')
  })

  it('starts again at midnight on a page that stays open', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: Date.parse('2026-12-31T21:59:50Z') })
    store.wallet.sales = { orders_count: 38, sales_cents: 520_000, commission_bps: 1000, commission_cents: 52_000 }
    await openPage('/merchant/store/wallet')
    await waitFor(() => expect(months()).toEqual(['December so far38 orders, EGP 5,200 in salesEGP 520']))
    store.wallet.sales = { orders_count: 0, sales_cents: 0, commission_bps: 1000, commission_cents: 0 }
    await act(async () => void vi.advanceTimersByTime(60_000))
    await waitFor(() => expect(months()).toEqual(['January so far0 orders, EGP 0 in salesEGP 0']))
  })

  it('tells a new store when the first one comes', async () => {
    await openPage('/merchant/store/wallet')
    await screen.findByText('Your first statement comes at the start of next month.')
    expect(months()).toHaveLength(1)
  })

  it('opens a month with its numbers and its orders', async () => {
    store.wallet.statements = [statement('2026-11', 2, 50_400, { commission_bps: 750, commission_cents: 3780 })]
    store.wallet.sold = [sold(42), sold(39)]
    const page = await openPage('/merchant/store/statements/2026-11')
    await heading('November statement', 1)
    await waitFor(() => expect(facts()).toEqual([
      'Delivered orders2', 'Sales after your offersEGP 504', 'Commission7.5%', 'Taken from your walletEGP 37.80',
    ]))
    const list = within(await screen.findByRole('list', { name: 'Orders' }))
    await waitFor(() => expect(list.getAllByRole('listitem').map((one) => plain(one))).toEqual([
      'Order #104229 Nov 2026EGP 252', 'Order #103929 Nov 2026EGP 252',
    ]))
    expect(screen.getByText('Delivery fees go to the driver and aren’t counted here.')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(page.path()).toBe('/merchant/store/wallet'))
  })

  it('says that this month is not taken yet', async () => {
    store.wallet.sales = { orders_count: 1, sales_cents: 20_000, commission_bps: 1000, commission_cents: 2000 }
    await openPage('/merchant/store/statements/2026-12')
    await heading('December statement', 1)
    await waitFor(() => expect(facts().at(-1)).toBe('Taken at the start of the month if it stays like thisEGP 20'))
  })

  it.each(['2026-13', '2027-01', '2026-10', 'soon'])('goes back to the wallet from %s, which has no statement', async (month) => {
    store.wallet.statements = [statement('2026-11', 62, 840_000)]
    const page = await openPage(`/merchant/store/statements/${month}`)
    await waitFor(() => expect(page.path()).toBe('/merchant/store/wallet'))
  })
})
