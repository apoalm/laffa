// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import type { AppRole, Locale } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { createCraftsman } from './craftsman/test-kit'
import { bootstrapFor, openPage, screenSize, stubBrowser } from './dashboard/test-kit'
import { createDriver } from './driver/test-kit'
import { createStore } from './merchant/test-kit'

// What stands at the top of the dashboards, and where the language went that stood there before.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown }, setLocale: vi.fn() }))
vi.mock('../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('../lib/locale.functions', () => ({ setLocale: mocks.setLocale }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const SETTINGS: Record<string, object> = {
  app_settings: { default_locale: 'ar', support_phone: null },
  platform_settings: {
    default_commission_bps: 1000, driver_fee_cents: 350, subscription_cents: null, free_months: 2, merchant_response_minutes: 10, driver_accept_minutes: 15,
    craftsman_accept_minutes: 30, complaint_hours: 24, review_days: 7, failed_orders_alert: 3, quote_minutes: 120, instapay_address: null, vodafone_cash_number: null,
  },
}
const clientOf = {
  merchant: () => createStore().client, driver: () => createDriver().client, craftsman: () => createCraftsman().client,
  admin: () => createStubClient(({ path }) => ({ body: SETTINGS[path] ?? [], headers: { 'content-range': '*/0' } })).client,
}
type Partner = keyof typeof clientOf

function signIn(role: Partner) {
  mocks.client.current = clientOf[role]()
  mocks.getBootstrap.mockResolvedValue(bootstrapFor(role satisfies AppRole))
}

beforeAll(stubBrowser)
beforeEach(() => {
  screenSize.isWide = true
  mocks.setLocale.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

const both = [['a laptop', true], ['a phone', false]] as const

describe.each(both)('the language, on %s', (_, isWide) => {
  beforeEach(() => void (screenSize.isWide = isWide))

  it.each([['merchant', '/merchant/store/account'], ['driver', '/driver/account'], ['craftsman', '/craftsman/account'], ['admin', '/admin/settings']] as const)(
    'of a %s is changed on their own page',
    async (role, href) => {
      signIn(role)
      await openPage(href)
      // The first page of a role loads its code.
      const row = await within(screen.getByRole('main')).findByRole('button', { name: /^Language/ }, { timeout: 5000 })
      if (role === 'admin') expect(row.textContent).toContain('Only for your own dashboard.')
      await userEvent.click(row)
      await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
      expect(mocks.setLocale).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ data: 'ar' satisfies Locale }))
      expect(within(screen.getByRole('main')).getByRole('button', { name: /^اللغة/ }).textContent).toContain('العربي')
    },
  )

  it('changes without taking away what is written and not saved', async () => {
    signIn('merchant')
    await openPage('/merchant/store/account')
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Hoda'))
    await userEvent.type(screen.getByLabelText('Name'), ' Said')
    await userEvent.click(within(screen.getByRole('main')).getByRole('button', { name: /^Language/ }))
    await waitFor(() => expect(document.documentElement.dir).toBe('rtl'))
    expect(screen.getByLabelText<HTMLInputElement>('الاسم').value).toBe('Hoda Said')
  })
})
