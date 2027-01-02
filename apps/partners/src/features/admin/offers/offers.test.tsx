// @vitest-environment jsdom
import { createStubClient } from '@laffa/api/stub-client'
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, screenSize, stubBrowser } from '../../dashboard/test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const offer = (id: string, store: string, more: object = {}) => ({
  id, target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 10, amount_cents: null, min_order_cents: null,
  starts_at: '2026-12-20T22:00:00Z', ends_at: '2026-12-31T22:00:00Z', weekdays: null as number[] | null, daily_from: null, daily_to: null,
  is_active: true, stopped_at: null as string | null, store: { name: store, center: { id: 1, name_ar: 'القوصية', name_en: 'El Qusiya' } },
  product: null, category: null, ...more,
})
let offers: ReturnType<typeof offer>[]
let calls: ReturnType<typeof createStubClient>['calls']
const writes = () => calls.filter(({ path }) => path === 'rpc/stop_offer')

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00Z') })
  offers = [
    offer('a', 'مشويات', { target: 'category', category_id: 'c', category: { name: 'لحوم' }, percent: 20, weekdays: [6, 0], daily_from: '15:00:00', daily_to: '18:00:00' }),
    offer('b', 'عطارة', { is_active: false }), offer('c', 'سوبر ماركت', { starts_at: '2026-12-30T22:00:00Z' }),
    offer('d', 'صيدلية', { stopped_at: '2026-12-23T00:00:00Z' }), offer('e', 'خضار', { ends_at: '2026-12-22T22:00:00Z' }),
  ]
  const stub = createStubClient(({ path, body }) => {
    if (path === 'partner_applications' || path === 'topup_requests') return { headers: { 'content-range': '*/0' } }
    if (path === 'rpc/stop_offer') {
      const { p_offer_id, p_stopped } = body as { p_offer_id: string; p_stopped: boolean }
      offers.find(({ id }) => id === p_offer_id)!.stopped_at = p_stopped ? '2026-12-24T12:00:00Z' : null
      return { status: 204 }
    }
    return { body: path === 'offers' ? offers.map((one) => ({ ...one })) : [] }
  })
  calls = stub.calls
  mocks.client.current = stub.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

/** The bell of a phone is a link too, and no offer. */
const stores = () => within(screen.getByRole('main')).getAllByRole('link').filter((link) => link.querySelector('bdi')).map((link) => link.querySelector('bdi')?.textContent)

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it.each([['', ['مشويات']], ['?tab=scheduled', ['سوبر ماركت']], ['?tab=stopped', ['صيدلية']], ['?tab=ended', ['عطارة', 'خضار']]])(
    'sorts the offers of every store: %s',
    async (search, expected) => {
      await openPage(`/admin/offers${search}`)
      await heading('Offers', 1)
      await findRow(expected[0]!)
      expect(stores()).toEqual(expected)
    },
  )

  it('says so if a tab is empty', async () => {
    offers.length = 0
    await openPage('/admin/offers')
    await screen.findByText('No offers here')
  })

  it('stops an offer after asking, and brings it back', async () => {
    const page = await openPage('/admin/offers')
    await userEvent.click(await findRow('مشويات'))
    await heading('20% off لحوم', isWide ? 2 : 1)
    expect(screen.getByText('مشويات, El Qusiya')).toBeTruthy()
    expect(screen.getByText('Saturday, Sunday, 3:00 PM – 6:00 PM')).toBeTruthy()
    await press('Stop offer')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Stop this offer?' })).getByRole('button', { name: 'Stop offer' }))
    await screen.findByText('Offer stopped.')
    expect(writes()[0]?.body).toEqual({ p_offer_id: 'a', p_stopped: true })
    // The list follows the offer, which stays open.
    await waitFor(() => expect(page.href()).toContain('tab=stopped'))
    await press('Bring offer back')
    await screen.findByText('Offer is back.')
    expect(writes()[1]?.body).toEqual({ p_offer_id: 'a', p_stopped: false })
    await waitFor(() => expect(page.href()).not.toContain('tab=stopped'))
  })

  it('is part of the navigation', async () => {
    await openPage('/admin/offers')
    const nav = within(screen.getByRole('navigation', { name: 'Admin dashboard' }))
    expect(nav.getByRole('link', { name: 'Offers' }).getAttribute('aria-current')).toBe('page')
    expect(nav.getByRole('link', { name: 'More' }).getAttribute('aria-current')).toBe('page')
    cleanup()
    await openPage('/admin/more')
    await heading('More', 1)
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Offers' })).toBeTruthy()
  })
})
