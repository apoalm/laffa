// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, heading, openPage, press, type Reply, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

/** The two tables, with one row each. */
let rows: Record<string, Record<string, unknown>>
/** What the database answers to a write in the place of doing it. */
let answer: (() => Reply) | null
let isDown = false
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ method }) => method === 'PATCH').map(({ path, body }) => [path, body])

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  answer = null
  isDown = false
  rows = {
    app_settings: { default_locale: 'ar', support_phone: '01000000009' },
    platform_settings: {
      default_commission_bps: 1250, driver_fee_cents: 350, subscription_cents: null, free_months: 2, merchant_response_minutes: 10,
      driver_accept_minutes: 15, craftsman_accept_minutes: 30, complaint_hours: 24, review_days: 7, failed_orders_alert: 3, quote_minutes: 120,
      instapay_address: 'laffa@instapay', vodafone_cash_number: null,
    },
  }
  const stub = createStubClient(({ method, path, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } }
    if (method === 'GET') return isDown ? { status: 500, body: {} } : { body: rows[path] ?? [] }
    if (answer) return answer()
    Object.assign(rows[path]!, body)
    return { body: { id: true } }
  })
  mocks.client.current = stub.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
  calls = stub.calls
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

const card = (name: string) => within(screen.getByRole('form', { name }))
const open = async () => {
  await openPage('/admin/settings')
  await screen.findByRole('form', { name: 'Money' })
}
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label)
async function fill(label: string, value: string) {
  await userEvent.clear(field(label))
  if (value) await userEvent.type(field(label), value)
}
const save = (name: string) => userEvent.click(card(name).getByRole('button', { name: 'Save' }))

describe('the settings', () => {
  it('show what is stored, the way people write it', async () => {
    await open()
    await heading('Settings', 1)
    expect(screen.getByRole('radio', { name: 'العربي' }).getAttribute('aria-checked')).toBe('true')
    const shown = [
      'Customer support number', 'Monthly merchant commission', 'Driver fee for each order', 'Monthly craftsman subscription',
      'Free period for drivers and craftsmen', 'Merchant answers the order', 'A driver accepts the order', 'A craftsman accepts the request',
      'Time to report a problem', 'Time to review', 'Alert after failed orders',
    ].map((label) => field(label).value)
    expect(shown).toEqual(['01000000009', '12.5', '3.50', '', '2', '10', '15', '30', '24', '7', '3'])
    expect(field('Monthly craftsman subscription').placeholder).toBe('Not set yet')
  })

  it('say so when they do not load, and never show empty fields instead', async () => {
    isDown = true
    await openPage('/admin/settings')
    await screen.findByText('We couldn’t load this.')
    expect(screen.queryByRole('textbox')).toBeNull()
    isDown = false
    await press('Try again')
    await screen.findByRole('form', { name: 'Money' })
  })
})

describe('a card', () => {
  it('about money saves its own columns', async () => {
    await open()
    await fill('Monthly merchant commission', '10')
    await fill('Driver fee for each order', '٣')
    await save('Money')
    await screen.findByText('Saved.')
    expect(writes()).toEqual([
      ['platform_settings', { default_commission_bps: 1000, driver_fee_cents: 300, subscription_cents: null, free_months: 2 }],
    ])
  })

  it('about time limits, and the one about what comes after, too', async () => {
    await open()
    await fill('A driver accepts the order', '20')
    await save('Time limits')
    await waitFor(() => expect(writes()).toHaveLength(1))
    await fill('Time to review', '14')
    await save('After the order')
    await waitFor(() => expect(writes()).toHaveLength(2))
    expect(writes()).toEqual([
      ['platform_settings', { merchant_response_minutes: 10, driver_accept_minutes: 20, craftsman_accept_minutes: 30, quote_minutes: 120 }],
      ['platform_settings', { complaint_hours: 24, review_days: 14, failed_orders_alert: 3 }],
    ])
  })

  it('about how long a quote is valid, from ten minutes to a day', async () => {
    await open()
    const label = 'How long a quote is valid, in minutes'
    expect(field(label).value).toBe('120')
    await fill(label, '5')
    await save('Time limits')
    await card('Time limits').findByText('Enter 10 to 1440 minutes (a full day).')
    expect(writes()).toEqual([])
    await fill(label, '180')
    await save('Time limits')
    await screen.findByText('Saved.')
    expect(writes()).toMatchObject([['platform_settings', { quote_minutes: 180 }]])
  })

  it('says where partners send money, and an empty one is none', async () => {
    await open()
    expect(field('InstaPay address').value).toBe('laffa@instapay')
    await fill('Vodafone Cash number', '19000')
    await save('Accounts for transfers')
    await card('Accounts for transfers').findByText('Enter a valid phone number.')
    expect(writes()).toEqual([])
    await fill('InstaPay address', '')
    await fill('Vodafone Cash number', '+20 10 0000 0009')
    await save('Accounts for transfers')
    await screen.findByText('Saved.')
    expect(writes()).toEqual([['platform_settings', { instapay_address: null, vodafone_cash_number: '01000000009' }]])
  })

  it('with a mistake does not stop the others', async () => {
    await open()
    await fill('Monthly merchant commission', '150')
    await save('Money')
    await card('Money').findByText('Enter a percentage from 0 to 100.')
    expect(writes()).toEqual([])
    await save('Time limits')
    await screen.findByText('Saved.')
    expect(writes()).toHaveLength(1)
    expect(field('Monthly merchant commission').value).toBe('150')
  })

  it('keeps what was typed when it is not saved', async () => {
    answer = () => ({ status: 500, body: {} })
    await open()
    await fill('Time to review', '9')
    await save('After the order')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(field('Time to review').value).toBe('9')
    expect(screen.queryByText('Saved.')).toBeNull()
  })

  it('does not say saved to somebody who is no longer an admin', async () => {
    answer = () => ({ status: 406, body: { code: 'PGRST116', message: 'no rows' } })
    await open()
    await save('General')
    await screen.findByText('You’re not allowed to do this.')
    expect(screen.queryByText('Saved.')).toBeNull()
  })
})

describe('the general card', () => {
  it('takes a short number, or none', async () => {
    await open()
    await fill('Customer support number', '19000')
    await save('General')
    await waitFor(() => expect(writes()).toHaveLength(1))
    await fill('Customer support number', '')
    await save('General')
    await waitFor(() => expect(writes()).toHaveLength(2))
    await fill('Customer support number', '12')
    await save('General')
    await screen.findByText('Enter a valid phone number.')
    expect(writes()).toEqual([
      ['app_settings', { default_locale: 'ar', support_phone: '19000' }],
      ['app_settings', { default_locale: 'ar', support_phone: null }],
    ])
  })

  it('changes the language of new visitors, and not of the admin', async () => {
    rows.app_settings!.default_locale = 'en'
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'العربي' }))
    await save('General')
    await screen.findByText('Saved.')
    expect(writes()).toEqual([['app_settings', { default_locale: 'ar', support_phone: '01000000009' }]])
    expect(document.documentElement.lang).toBe('en')
    await heading('Settings', 1)
  })
})

it('are under "More" on a phone', async () => {
  screenSize.isWide = false
  const page = await openPage('/admin/settings')
  await screen.findByRole('form', { name: 'Money' })
  expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'More' }).getAttribute('aria-current')).toBe('page')
  await press('Back')
  await heading('More', 1)
  expect(page.path()).toBe('/admin/more')
})
