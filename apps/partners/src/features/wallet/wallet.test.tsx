// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetSound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, heading, openPage, press, refuse, resize, screenSize, stubBrowser } from '../dashboard/test-kit'
import { BROKEN, createDriver, order } from '../driver/test-kit'
import { createStore } from '../merchant/test-kit'
import { entry, topup } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

let driver: ReturnType<typeof createDriver>
let store: ReturnType<typeof createStore>
/** Signs in the other partner. */
function asMerchant() {
  mocks.client.current = store.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
}

beforeAll(() => {
  stubBrowser()
  stubSound()
})
beforeEach(() => {
  screenSize.isWide = true
  resetSound()
  URL.createObjectURL = () => 'blob:receipt'
  URL.revokeObjectURL = () => {}
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T14:00:00Z') })
  driver = createDriver()
  store = createStore()
  mocks.client.current = driver.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('driver'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  stubBrowser()
  stubSound()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const balance = () => plain(document.querySelector('[data-balance]'))
const entries = () => screen.getAllByRole('listitem').filter((one) => one.hasAttribute('data-entry')).map((one) => plain(one))
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const photo = () => new File(['x'], 'transfer.jpg', { type: 'image/jpeg' })
const attach = () => userEvent.upload(screen.getByLabelText(/^Photo of the transfer/), photo())
const requests = () => driver.writes().filter(({ path }) => path === 'rpc/request_topup').map(({ body }) => body)

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('says how many orders the balance of a driver covers', async () => {
    driver.db.freeUntil = null
    driver.wallet.balance = 8700
    await openPage('/driver/wallet')
    await heading('Wallet', 1)
    await waitFor(() => expect(balance()).toContain('Your balanceEGP 87Covers the fee of 29 orders, EGP 3 each.'))
    expect(screen.getByRole('link', { name: 'Add money' }).getAttribute('href')).toBe('/driver/wallet/add')
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Wallet' }).getAttribute('aria-current')).toBe('page')
  })

  it('says when it covers none, and when nothing is taken yet', async () => {
    driver.db.freeUntil = null
    driver.wallet.balance = 299
    await openPage('/driver/wallet')
    await waitFor(() => expect(balance()).toContain('Doesn’t cover the fee of an order, EGP 3.'))
    cleanup()
    driver.db.freeUntil = '2027-02-24T22:00:00Z'
    driver.wallet.balance = 0
    await openPage('/driver/wallet')
    await waitFor(() => expect(balance()).toContain('EGP 0No fees until 24 Feb 2027. Then EGP 3 for each order.'))
    expect(await screen.findByText('No activity yet')).toBeTruthy()
    // Nothing to pay out.
    expect(screen.queryByRole('link', { name: /Want your balance in cash/ })).toBeNull()
  })

  it('writes what moved, which way, and why', async () => {
    driver.wallet.balance = 8700
    const number = { order: { number: 1042 } }
    driver.wallet.entries = [
      entry(9, 'order_fee', -300, number),
      entry(8, 'discount_compensation', 3000, number),
      entry(7, 'failed_order_compensation', 9500, { order: { number: 1025 } }),
      entry(6, 'payout', -13_500, { payout_method: 'cash' }),
      entry(5, 'topup', 10_000, { topup: { method: 'vodafone_cash' } }),
      entry(4, 'adjustment', 500, { reason: 'تعويض عن عطل' }),
    ]
    await openPage('/driver/wallet')
    await screen.findByText('Activity')
    await waitFor(() => expect(entries()).toHaveLength(6))
    const at = '26 Dec 2026, 2:41 PM'
    expect(entries()).toEqual([
      `Fee for order #1042${at}− EGP 3`,
      `Discount on order #1042The customer paid less. Laffa covers it · ${at}+ EGP 30`,
      `Order #1025 repaidNot received · ${at}+ EGP 95`,
      `Laffa sent you your balanceCash · ${at}− EGP 135`,
      `Money addedVodafone Cash · ${at}+ EGP 100`,
      `Adjustment by Laffaتعويض عن عطل · ${at}+ EGP 5`,
    ])
    // Apart from the date after it, or an Arabic page would put the day before the name.
    for (const text of ['تعويض عن عطل', 'Cash', 'Vodafone Cash']) expect(screen.getByText(text).tagName).toBe('BDI')
    expect(screen.getByRole('link', { name: 'Want your balance in cash? Contact us' }).getAttribute('href')).toBe('tel:19000')
  })

  it('takes a transfer with its photo', async () => {
    const page = await openPage('/driver/wallet/add')
    await heading('Add money', 1)
    await screen.findByText('laffa@instapay')
    await userEvent.click(screen.getByRole('radio', { name: 'Vodafone Cash' }))
    expect(screen.getByText('01000000009')).toBeTruthy()
    expect(screen.queryByText('laffa@instapay')).toBeNull()
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
    await press('Copy')
    await screen.findByText('Copied.')
    expect(writeText).toHaveBeenCalledWith('01000000009')

    await press('Send for review')
    await screen.findByText('Enter an amount from EGP 1 to 50,000.')
    await screen.findByText('Add a photo of the transfer.')
    expect(requests()).toEqual([])
    // The first mistake gets the focus a moment later, which must not happen between two letters.
    await waitFor(() => expect(document.activeElement).toBe(field('How much did you send?')))

    await userEvent.type(field('How much did you send?'), '100')
    await attach()
    await screen.findByText('Uploaded')
    // What is typed and the photo stay when a tablet is turned.
    resize(!isWide)
    expect(field('How much did you send?').value).toBe('100')
    expect(screen.getByText('Uploaded')).toBeTruthy()
    resize(isWide)
    await press('Send for review')
    await screen.findByText('Got it. We’ll check it and add the money.')
    await waitFor(() => expect(page.path()).toBe('/driver/wallet'))
    expect(requests()).toEqual([{ p_amount_cents: 10_000, p_method: 'vodafone_cash', p_receipt_path: 'topup_receipt/new.webp' }])
    expect(plain(await screen.findByText(/^Transfer of/))).toBe('Transfer of EGP 100')
    expect(screen.getByText('In review')).toBeTruthy()
    expect(screen.getByText('Vodafone Cash').tagName).toBe('BDI')
  })

  it('sends the same photo again after a lost answer', async () => {
    let isLost = true
    driver.db.answer = (path) => {
      if (path !== 'rpc/request_topup' || !isLost) return undefined
      isLost = false
      return { status: 503, body: {} }
    }
    const page = await openPage('/driver/wallet/add')
    await screen.findByText('laffa@instapay')
    await userEvent.type(field('How much did you send?'), '100')
    await attach()
    await screen.findByText('Uploaded')
    await press('Send for review')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(page.path()).toBe('/driver/wallet/add')
    // It may have arrived, and the first one counts: another amount would be lost without a word.
    expect(field('How much did you send?').readOnly).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('radio', { name: 'Vodafone Cash' }).disabled).toBe(true)
    await press('Send for review')
    await waitFor(() => expect(page.path()).toBe('/driver/wallet'))
    expect(requests()).toHaveLength(2)
    expect(requests()[0]).toEqual(requests()[1])
  })

  it('shows the money as soon as an admin approves, while the page is open', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: Date.parse('2026-12-26T14:00:00Z') })
    driver.wallet.topups = [topup('a', 'pending')]
    await openPage('/driver/wallet')
    await screen.findByText('In review')
    driver.wallet.topups = [topup('a', 'approved')]
    driver.wallet.balance = 10_000
    driver.wallet.entries = [entry(1, 'topup', 10_000, { topup: { method: 'instapay' } })]
    await act(async () => void vi.advanceTimersByTime(60_000))
    await waitFor(() => expect(screen.queryByText('In review')).toBeNull())
    await waitFor(() => expect(balance()).toContain('EGP 100'))
    await waitFor(() => expect(entries()).toHaveLength(1))
  })

  it('does not hide that the transfers did not load', async () => {
    driver.db.answerRead = (path) => (path === 'topup_requests' ? BROKEN : undefined)
    await openPage('/driver/wallet')
    await screen.findByText('We couldn’t load this.')
    expect(balance()).toContain('EGP 0')
  })

  it('says that three are enough', async () => {
    driver.db.answer = (path) => (path === 'rpc/request_topup' ? refuse('too_many_topups') : undefined)
    await openPage('/driver/wallet/add')
    await screen.findByText('laffa@instapay')
    await userEvent.type(field('How much did you send?'), '100')
    await attach()
    await screen.findByText('Uploaded')
    await press('Send for review')
    await screen.findByText('You have 3 transfers in review. Wait for an answer first.')
  })

  it('has no choice with one account, and no form without any', async () => {
    driver.wallet.accounts.vodafone_cash = null
    await openPage('/driver/wallet/add')
    await screen.findByText('laffa@instapay')
    expect(screen.queryByRole('radio')).toBeNull()
    cleanup()
    driver.wallet.accounts.instapay = null
    await openPage('/driver/wallet/add')
    await screen.findByText('You can’t add money here right now. Call customer service.')
    expect(screen.queryByRole('button', { name: 'Send for review' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Contact customer support' }).getAttribute('href')).toBe('tel:19000')
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy()
  })

  it('says why a transfer was rejected', async () => {
    driver.wallet.topups = [topup('b', 'rejected', { rejection_reason: 'المبلغ مش زي الصورة' })]
    await openPage('/driver/wallet')
    await screen.findByText('المبلغ مش زي الصورة')
    expect(plain(document.body)).toContain('Transfer of EGP 100 was rejected')
  })

  it('leads from the orders to the wallet when the balance is too low', async () => {
    driver.db.hasBalance = false
    await openPage('/driver/orders?tab=offers')
    await heading('Your balance is too low')
    expect(screen.getByRole('link', { name: 'Add money' }).getAttribute('href')).toBe('/driver/wallet/add')
  })

  it('reads the wallet again after a delivery', async () => {
    driver.wallet.balance = 600
    driver.db.orders.push(order(1, 'picked_up'))
    const page = await openPage('/driver/wallet')
    await waitFor(() => expect(balance()).toContain('EGP 6'))
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: /^Orders/ }))
    await userEvent.click(await screen.findByRole('link', { name: /^Order #1001/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delivered' }))
    driver.wallet.balance = 300
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, delivered' }))
    await waitFor(() => expect(page.path()).toBe('/driver/orders'))
    await userEvent.click(within(screen.getByRole('navigation')).getByRole('link', { name: 'Wallet' }))
    await waitFor(() => expect(balance()).toContain('EGP 3'))
  })

  it('is a part of the store for a merchant, who can owe', async () => {
    asMerchant()
    store.wallet.balance = -42_000
    store.wallet.entries = [
      entry(3, 'store_refund', -8000, { order: { number: 1036 } }),
      entry(2, 'commission', -84_000, { statement: { month: '2026-11-01', commission_bps: 1000, sales_cents: 840_000 } }),
    ]
    const page = await openPage('/merchant/store')
    if (isWide) {
      await waitFor(() => expect(page.path()).toBe('/merchant/store/details'))
      await userEvent.click(await screen.findByRole('radio', { name: 'Wallet' }))
    } else {
      const link = await screen.findByRole('link', { name: /^Wallet/ })
      await waitFor(() => expect(plain(link)).toBe('WalletYou owe EGP 420'))
      await userEvent.click(link)
    }
    await waitFor(() => expect(balance()).toContain('You owe LaffaEGP 420Your store stays open. Add money to pay it off.'))
    await waitFor(() => expect(entries()).toEqual([
      'Refund for order #103626 Dec 2026, 2:41 PM− EGP 80',
      'November commission10% of EGP 8,400 in sales · 26 Dec 2026, 2:41 PM− EGP 840',
    ]))
    expect(screen.getByRole('link', { name: 'Add money' }).getAttribute('href')).toBe('/merchant/store/wallet/add')
    // Somebody who owes has nothing to be paid.
    expect(screen.queryByRole('link', { name: /Want your balance in cash/ })).toBeNull()
  })

  it('lets a merchant add money, and come back', async () => {
    asMerchant()
    const page = await openPage('/merchant/store/wallet/add')
    await screen.findByText('laffa@instapay')
    await userEvent.type(field('How much did you send?'), '420')
    await attach()
    await screen.findByText('Uploaded')
    await press('Send for review')
    await waitFor(() => expect(page.path()).toBe('/merchant/store/wallet'))
  })
})
