// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetSound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, heading, openPage, refuse, screenSize, stubBrowser } from '../dashboard/test-kit'
import { entry } from '../wallet/test-kit'
import { createCraftsman } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let craftsman: ReturnType<typeof createCraftsman>

beforeAll(() => {
  stubBrowser()
  stubSound()
})
beforeEach(() => {
  screenSize.isWide = true
  resetSound()
  // In Cairo it is the 23rd of March, at noon.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-03-23T10:00:00Z') })
  craftsman = createCraftsman()
  mocks.client.current = craftsman.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('craftsman'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

/** Without what keeps a price on one line, and a number apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const page = () => plain(document.body) ?? ''
const balance = () => plain(document.querySelector('[data-balance] p + p'))
const subscription = async () => plain((await heading('Subscription', 2)).closest('section'))
const renewal = () => screen.getByRole<HTMLButtonElement>('switch', { name: 'Automatic renewal' })
const notice = () => plain(screen.queryByRole('note'))
const dialog = (name: string) => screen.findByRole('dialog', { name })
const renewals = () => craftsman.writes().filter(({ path }) => path === 'rpc/set_subscription_renewal').map(({ body }) => body)
/** Ends at the first moment of a day in Cairo, which is still in winter time. */
const until = (day: string) => `${new Date(Date.parse(`${day}T00:00:00Z`) - 7_200_000).toISOString()}`

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it.each([
    ['free', { status: 'trial', ends_at: until('2027-04-26') }, 0, 'No need to add money now.', 'Free', 'Free until 25 Apr 2027. Then EGP 100 each month.'],
    ['running', { status: 'active', ends_at: until('2027-04-26') }, 20_000, 'Enough for 2 months.', 'Running', 'Running until 25 Apr 2027. Then EGP 100 each month.'],
    ['running, and short', { status: 'active', ends_at: until('2027-04-26') }, 4000, 'EGP 60 short of one month.', 'Running', 'Running until 25 Apr 2027. Then EGP 100 each month.'],
    ['turned off', { status: 'active', ends_at: until('2027-04-26'), renews: false }, 20_000, undefined, 'Running', 'Running until 25 Apr 2027, then it stops.'],
    ['stopped', { status: 'expired', ends_at: until('2027-03-20') }, 4000, 'EGP 60 short of one month.', 'Stopped', 'Stopped since 20 Mar. No requests show up.It renews by itself once your money is approved'],
    ['without a price', { status: 'trial', ends_at: until('2027-03-20'), price_cents: null }, 0, 'No need to add money now.', 'Free', 'Free until Laffa sets the price. You’ll have a week from that day.'],
  ])('says how the subscription stands: %s', async (_name, more, cents, hint, badge, text) => {
    Object.assign(craftsman.db.subscription, more)
    craftsman.wallet.balance = cents
    await openPage('/craftsman/wallet')
    expect(await subscription()).toContain(badge + text)
    if (hint) expect(balance()).toBe(hint)
    else expect(document.querySelector('[data-balance] p + p')).toBeNull()
    expect(renewal().getAttribute('aria-checked')).toBe(String(craftsman.db.subscription.renews))
  })

  it('takes the price from the database', async () => {
    craftsman.db.subscription.price_cents = 7550
    craftsman.wallet.balance = 7550
    await openPage('/craftsman/wallet')
    expect(await subscription()).toContain('Then EGP 75.50 each month.')
    expect(balance()).toBe('Enough for 1 month.')
  })

  it('says which month was paid for', async () => {
    craftsman.wallet.entries.push(entry(2, 'subscription', -10_000, { period_starts_on: '2027-02-26', created_at: '2027-02-25T22:07:00Z' }), entry(1, 'topup', 30_000))
    await openPage('/craftsman/wallet')
    await heading('Activity')
    const [paid] = screen.getAllByRole('listitem').filter((one) => one.hasAttribute('data-entry'))
    expect(plain(paid)).toContain('One month’s subscription26 Feb to 25 Mar · ')
    expect(plain(paid)).toContain('− EGP 100')
  })

  it.each([
    ['renews', 3, 20_000, true, 'Your subscription renews in 3 daysEGP 100 is taken from your wallet on 26 Mar.'],
    ['stops, because the money is short', 3, 4000, true, 'Your subscription stops in 3 daysYou’re EGP 60 short. Add money before 26 Mar to keep getting requests.'],
    ['stops, as they wanted', 1, 20_000, false, 'Your subscription stops in 1 dayRunning until 23 Mar 2027, then it stops.'],
  ])('warns above every page when it %s', async (_name, days, cents, renews, text) => {
    Object.assign(craftsman.db.subscription, { ends_at: until(`2027-03-${23 + days}`), renews })
    craftsman.wallet.balance = cents
    for (const path of ['requests', 'wallet', 'reviews', 'account']) {
      await openPage(`/craftsman/${path}`)
      await waitFor(() => expect(notice()).toBe(text))
      cleanup()
    }
  })

  it.each([
    ['four days are left', { ends_at: until('2027-03-27') }],
    ['there is no price', { ends_at: until('2027-03-24'), price_cents: null }],
    ['it has stopped already', { ends_at: until('2027-03-20'), status: 'expired' }],
  ])('does not warn when %s', async (_name, more) => {
    Object.assign(craftsman.db.subscription, more)
    await openPage('/craftsman/wallet')
    await subscription()
    await heading('No activity yet')
    expect(notice()).toBeUndefined()
  })

  it('turns renewal off after a question', async () => {
    craftsman.db.subscription.ends_at = until('2027-04-26')
    await openPage('/craftsman/wallet')
    await subscription()
    await userEvent.click(renewal())
    const sheet = await dialog('Turn off renewal?')
    expect(plain(sheet)).toContain('Your subscription runs until 25 Apr 2027. After that, no requests show up.')
    expect(renewals()).toEqual([])
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, turn it off' }))
    await waitFor(() => expect(renewal().getAttribute('aria-checked')).toBe('false'))
    expect(renewals()).toEqual([{ p_renews: false }])
    expect(await subscription()).toContain('then it stops.')
    expect(screen.queryByRole('dialog')).toBeNull()
    // Nothing is taken before the end, so there is nothing to ask.
    await userEvent.click(renewal())
    await waitFor(() => expect(renewal().getAttribute('aria-checked')).toBe('true'))
    expect(renewals()).toEqual([{ p_renews: false }, { p_renews: true }])
  })

  it('asks before it pays at once', async () => {
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-20'), renews: false })
    craftsman.wallet.balance = 20_000
    await openPage('/craftsman/wallet')
    await subscription()
    await userEvent.click(renewal())
    const sheet = await dialog('Renew now?')
    expect(plain(sheet)).toContain('EGP 100 is taken from your wallet right away, and the month starts today.')
    expect(renewals()).toEqual([])
    craftsman.db.answer = (path) => {
      if (path !== 'rpc/set_subscription_renewal') return undefined
      Object.assign(craftsman.db.subscription, { status: 'active', ends_at: until('2027-04-23'), renews: true })
      craftsman.wallet.balance = 10_000
      return { status: 204 }
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, renew' }))
    await waitFor(async () => expect(await subscription()).toContain('Running until 22 Apr 2027.'))
    expect(renewals()).toEqual([{ p_renews: true, p_price_cents: 10_000 }])
    // The money is gone from the balance too.
    await waitFor(() => expect(balance()).toBe('Enough for 1 month.'))
  })

  it('pays no price that nobody saw', async () => {
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-20'), renews: false })
    craftsman.wallet.balance = 50_000
    await openPage('/craftsman/wallet')
    await subscription()
    await userEvent.click(renewal())
    const sheet = await dialog('Renew now?')
    craftsman.db.answer = () => {
      craftsman.db.subscription.price_cents = 30_000
      return refuse('price_changed')
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, renew' }))
    await screen.findByText('The subscription price has changed. See the new one.')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    craftsman.db.answer = null
    await userEvent.click(renewal())
    expect(plain(await dialog('Renew now?'))).toContain('EGP 300 is taken from your wallet right away')
  })

  it('asks with the money that arrived in the meantime', async () => {
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-20'), renews: false })
    await openPage('/craftsman/wallet')
    await subscription()
    // The page still shows an empty wallet, and the database knows better.
    craftsman.wallet.balance = 20_000
    craftsman.db.answer = () => refuse('price_changed')
    await userEvent.click(renewal())
    expect(plain(await dialog('Renew now?'))).toContain('EGP 100 is taken from your wallet right away')
    expect(screen.queryByText(/price has changed/)).toBeNull()
    expect(plain(document.querySelector('[data-balance]'))).toContain('EGP 200')
  })

  it('does not ask when the money is short: a top-up renews it later', async () => {
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-20'), renews: false })
    craftsman.wallet.balance = 4000
    await openPage('/craftsman/wallet')
    await subscription()
    await userEvent.click(renewal())
    await waitFor(() => expect(renewal().getAttribute('aria-checked')).toBe('true'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leads from a stopped subscription to what helps', async () => {
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-20') })
    const opened = await openPage('/craftsman/requests')
    await heading('Your subscription has stopped')
    await userEvent.click(screen.getByRole('link', { name: 'Add money' }))
    await waitFor(() => expect(opened.path()).toBe('/craftsman/wallet/add'))
    cleanup()
    // Money alone would not start it again.
    craftsman.db.subscription.renews = false
    const again = await openPage('/craftsman/requests')
    await heading('Your subscription has stopped')
    expect(page()).toContain('Stopped since 20 Mar. No requests show up.')
    await userEvent.click(screen.getByRole('link', { name: 'Automatic renewal' }))
    await waitFor(() => expect(again.path()).toBe('/craftsman/wallet'))
  })

  it('does not ask for money that is there, in the minutes until the month is taken', async () => {
    // It ended at midnight, and the daily job runs seven minutes later.
    vi.setSystemTime(Date.parse('2027-03-23T22:03:00Z'))
    Object.assign(craftsman.db.subscription, { status: 'expired', ends_at: until('2027-03-24') })
    craftsman.wallet.balance = 10_000
    await openPage('/craftsman/requests')
    await heading('Your subscription is renewing')
    expect(page()).toContain('Wait a few minutes.')
    expect(screen.queryByRole('link', { name: 'Add money' })).toBeNull()
    cleanup()
    await openPage('/craftsman/wallet')
    const text = await subscription()
    expect(text).toContain('RunningYour subscription is renewing. Wait a few minutes.')
    expect(text).not.toMatch(/Stopped|once your money is approved/)
    cleanup()
    // Without the money it stopped, and says what helps.
    craftsman.wallet.balance = 9999
    await openPage('/craftsman/requests')
    await heading('Your subscription has stopped')
    expect(screen.getByRole('link', { name: 'Add money' })).toBeTruthy()
  })

  it('shows who they are for customers, and what only an admin changes', async () => {
    craftsman.db.subscription.ends_at = until('2027-04-26')
    await openPage('/craftsman/account')
    expect((await screen.findByRole('img', { name: 'Hoda' })).getAttribute('src')).toContain('craftsman_photo/1.webp')
    const fact = (name: string) => plain(screen.getByText(name, { selector: 'dt' }).nextElementSibling)
    expect(fact('Mobile number')).toBe('+20 10 1234 5678')
    expect(fact('Center')).toBe('El Qusiya')
    expect(fact('Trades')).toBe('Plumber, AC repair')
    expect(fact('Subscription')).toBe('Running until 25 Apr 2027. Then EGP 100 each month.')
    expect(screen.getByRole('link', { name: 'Contact customer support' }).getAttribute('href')).toBe('tel:19000')
    expect(screen.getAllByRole('button', { name: 'Sign out' }).length).toBeGreaterThan(0)
  })
})
