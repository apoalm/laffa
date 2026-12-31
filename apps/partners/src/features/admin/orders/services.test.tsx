// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, openPage, press, refuse, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { ago, createOffice, day, move, order, service, uuid } from './test-kit'

// Requests for craftsmen among the orders of an admin.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let office: ReturnType<typeof createOffice>
/** Something that happens elsewhere. */
const change = (work: () => void) =>
  act(async () => {
    work()
    office.change()
  })

beforeAll(stubBrowser)
beforeEach(() => {
  // Two in the afternoon in Cairo.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T12:00:00Z') })
  screenSize.isWide = true
  office = createOffice()
  mocks.client.current = office.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
/** The number stays in one piece in a line that runs from right to left. */
const request = (number: number) => `Plumber request \u2066#${number}`
const open = async (n: number) => {
  const page = await openPage(`/admin/orders/${uuid(n)}`)
  await screen.findByText('What happened')
  return page
}
const button = (name: string) => screen.queryByRole('button', { name })
const dialog = (name: string) => screen.findByRole('dialog', { name })
const inside = (sheet: HTMLElement, name: string) => userEvent.click(within(sheet).getByRole('button', { name }))
const events = () => [...document.querySelectorAll('[data-event]')].map((one) => plain(one)?.replace(/^[\d:]+ [AP]M/, ''))
const now = { timing: 'now', scheduled_on: null, scheduled_period: null }

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('has them among the orders, and says which ones need somebody', async () => {
    office.db.orders.push(order(1, 'pending'))
    office.db.services.push(
      service(2, 'pending', { offer: { created_at: ago(34) } }), service(3, 'approved', { scheduled_on: day(-1), scheduled_period: 'evening' }),
      service(4, 'pending', { scheduled_on: day(0), scheduled_period: 'morning', offer: null }), service(5, 'accepted'), service(6, 'completed'),
    )
    await openPage('/admin/orders')
    expect(plain(await findRow(request(1002)))).toMatch(/Plumber request #1002 ?No craftsman for 34 min ?El Hamra · Tomorrow · Afternoon 12–5 ?منى أحمد · El Qusiya/)
    expect(plain(row(request(1003)))).toContain('Open since yesterday')
    expect(plain(row(request(1004)))).toContain('Time passed')
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /^Orders ?3 orders need you$/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'In progress 2' }))
    expect(plain(await findRow(request(1005)))).toContain('With a craftsman')
    await userEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    expect(plain(await findRow(request(1006)))).toContain('Done')
  })

  it('finds one by its number', async () => {
    office.db.services.push(service(2, 'rejected_after_quote'))
    await openPage('/admin/orders')
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search by order or request number' }), '1002')
    expect(plain(await findRow(request(1002)))).toContain('Declined')
  })

  it('shows one that nobody took, and assigns it', async () => {
    office.db.lateCancels = 2
    office.db.services.push(service(2, 'pending', { offer: { created_at: ago(34) } }), service(9, 'accepted', { ...now, craftsman_id: 'm-2' }))
    await open(2)
    expect(screen.getAllByRole('note').map(plain)).toContain('No craftsman for 34 min. Call a craftsman and assign it.')
    expect(screen.getByText('حنفية المطبخ بتنقط')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Enlarge Photo 1 of the problem' })).toBeTruthy()
    expect(screen.getByText('Cancelled 2 times after accepting')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Call the customer, منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(events()).toEqual(['The customer asked'])
    expect(button('Give it back to the craftsmen')).toBeNull()
    await press('Assign a craftsman')
    const sheet = await dialog('Assign to whom?')
    const names = await waitFor(() => {
      const found = within(sheet).getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))
      expect(found).toHaveLength(3)
      return found
    })
    expect(names).toEqual(['محمد عبد الرحيم', 'سيد حسن', 'عمر فتحي'])
    for (const text of ['Available, no requests', 'Available, has a “now” request', 'Not available', 'Those whose subscription stopped, or who have a visit at that time, aren’t listed.']) {
      expect(within(sheet).getByText(text)).toBeTruthy()
    }
    // Whom they call is whom they mean.
    await userEvent.click(within(sheet).getByRole('link', { name: 'Call عمر فتحي' }))
    await inside(sheet, 'Assign request')
    await waitFor(() => expect(office.writes()).toEqual([{ path: 'rpc/assign_service', body: { p_id: uuid(2), p_craftsman_id: 'm-3' } }]))
    await waitFor(() => expect(events()).toEqual(['The customer asked', 'Laffa assigned it to عمر فتحي']))
    expect(button('Assign a craftsman')).toBeNull()
  })

  it('does not say that somebody has no requests when they have visits on other days', async () => {
    office.db.services.push(service(2, 'pending'), service(9, 'approved', { scheduled_on: day(3) }))
    await open(2)
    await press('Assign a craftsman')
    const sheet = await dialog('Assign to whom?')
    // One of each: the third one is not available.
    expect(await within(sheet).findAllByText('Available, has other visits')).toHaveLength(1)
    expect(within(sheet).getAllByText('Available, no requests')).toHaveLength(1)
  })

  it('says that a craftsman was faster, and assigns nobody', async () => {
    office.db.services.push(service(2, 'pending'))
    await open(2)
    await press('Assign a craftsman')
    await dialog('Assign to whom?')
    await change(() => void (office.db.services = [service(2, 'accepted')]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText('This request has changed. Check where it is now.')).toBeTruthy()
    expect(office.writes()).toEqual([])
  })

  it('keeps the question when the one they chose cannot take it', async () => {
    office.db.services.push(service(2, 'pending'))
    office.db.answer = () => refuse('craftsman_not_available')
    await open(2)
    await press('Assign a craftsman')
    const sheet = await dialog('Assign to whom?')
    await within(sheet).findAllByRole('radio')
    await inside(sheet, 'Assign request')
    expect(await screen.findByText('This craftsman can’t take it. Choose another one.')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Assign to whom?' })).toBeTruthy()
  })

  it('gives one back, or moves it, before there is a price', async () => {
    office.db.services.push(service(2, 'accepted'))
    await open(2)
    expect(screen.getByRole('link', { name: 'Call محمد عبد الرحيم' }).getAttribute('href')).toBe('tel:+201000000007')
    expect(plain(document.body)).toContain('4.9')
    await press('Move it to another craftsman')
    const sheet = await dialog('Assign to whom?')
    await waitFor(() => expect(within(sheet).getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual(['سيد حسن', 'عمر فتحي']))
    await inside(sheet, 'Back')
    await press('Give it back to the craftsmen')
    await inside(await dialog('Take the request from \u2068محمد عبد الرحيم\u2069?'), 'Give it back to the craftsmen')
    await waitFor(() => expect(office.writes()).toEqual([{ path: 'rpc/release_service', body: { p_id: uuid(2), p_from_craftsman_id: 'm-1' } }]))
    await waitFor(() => expect(events()).toEqual(['The customer asked', 'محمد عبد الرحيم accepted', 'Laffa took it back from محمد عبد الرحيم']))
    expect(await screen.findByText('The request is back with the craftsmen.')).toBeTruthy()
  })

  it('does not give one back whose time is over, as no craftsman would see it', async () => {
    office.db.services.push(service(2, 'accepted', { scheduled_on: day(0), scheduled_period: 'morning' }))
    await open(2)
    expect(button('Give it back to the craftsmen')).toBeNull()
    await press('Move it to another craftsman')
    const sheet = await dialog('Assign to whom?')
    await waitFor(() => expect(within(sheet).getAllByRole('radio')).toHaveLength(2))
    await inside(sheet, 'Assign request')
    await waitFor(() => expect(office.writes()).toEqual([{ path: 'rpc/assign_service', body: { p_id: uuid(2), p_craftsman_id: 'm-2', p_from_craftsman_id: 'm-1' } }]))
  })

  it('has the day when one was over, and not "now" for ever', async () => {
    const past = { closed_at: '2026-12-04T10:00:00Z', created_at: '2026-12-04T08:00:00Z' }
    office.db.services.push(service(2, 'completed', { ...now, ...past }), service(3, 'completed', { ...past, scheduled_on: '2026-12-03' }))
    await openPage('/admin/orders?tab=done')
    expect(plain(await findRow(request(1002)))).toContain('El Hamra · 4 Dec')
    expect(plain(row(request(1003)))).toContain('El Hamra · 4 Dec')
    cleanup()
    await open(2)
    const main = plain(screen.getByRole('main'))
    expect(main).toMatch(/حنفية المطبخ بتنقط.*4 Dec/)
    expect(main).not.toMatch(/Now/)
    cleanup()
    // The day that it was for is still worth something in its own page.
    await open(3)
    expect(plain(screen.getByRole('main'))).toContain('Thu 3 Dec · Afternoon 12–5')
  })

  it('can only call it off once there is a price', async () => {
    office.db.services.push(service(2, 'quoted', { quotes: [{ id: 1, quote_cents: 350_000, created_at: ago(7) }, { id: 2, quote_cents: 35_000, created_at: ago(6) }] }))
    await open(2)
    expect(screen.getByText(/After a price, it can’t go to another craftsman/)).toBeTruthy()
    expect(plain(document.body)).toMatch(/EGP 350.*تغيير الخلاط كله/)
    expect(plain(document.body)).toContain('Was EGP 3,500, changed 1:54 PM')
    expect(events()).toEqual(['The customer asked', 'محمد عبد الرحيم accepted', 'Price EGP 3,500', 'Changed to EGP 350'])
    expect([button('Give it back to the craftsmen'), button('Move it to another craftsman'), button('The job is done')]).toEqual([null, null, null])
    await press('Cancel request')
    const sheet = await dialog('Why cancel this request?')
    expect(within(sheet).getByText('Both sides are told that Laffa cancelled. Only admins see the reason.')).toBeTruthy()
    await userEvent.click(within(sheet).getByRole('radio', { name: 'The craftsman doesn’t answer' }))
    await inside(sheet, 'Cancel request')
    await waitFor(() => expect(office.writes()).toEqual([
      { path: 'rpc/admin_cancel_service', body: { p_id: uuid(2), p_reason: 'The craftsman doesn’t answer', p_from_status: 'quoted', p_from_craftsman_id: 'm-1' } },
    ]))
    await waitFor(() => expect(events()?.at(-1)).toBe('Laffa cancelledReason: The craftsman doesn’t answer'))
  })

  it('closes one that the craftsman forgot', async () => {
    office.db.services.push(service(2, 'approved', { scheduled_on: day(-1), scheduled_period: 'evening' }))
    await open(2)
    expect(screen.getAllByRole('note').map(plain)).toContain('Open since yesterday. The day is over and the request is still open. Call both, and close it yourself if the job is done.')
    await press('The job is done')
    const sheet = await dialog('Is the job really done?')
    expect(plain(sheet)).toContain('The customer is told to pay EGP 350 in cash and can rate.')
    await inside(sheet, 'Yes, done')
    await waitFor(() => expect(office.writes()).toEqual([{ path: 'rpc/complete_service', body: { p_id: uuid(2) } }]))
    await waitFor(() => expect(events()?.at(-1)).toBe('Job doneRecorded by an admin'))
  })

  it('says what is wrong next to its number, and once under it', async () => {
    const past = { scheduled_on: day(-1), scheduled_period: 'evening', offer: null }
    office.db.services.push(service(2, 'pending', past), service(3, 'approved', past), service(4, 'pending', { offer: { created_at: ago(34) } }))
    // A phone has the header of the page around the number, and a laptop the one of the panel.
    const beside = async (n: number) => {
      await open(n)
      return plain(screen.getByRole('heading', { name: (name) => name.includes(request(1000 + n)), level: isWide ? 2 : 1 }).closest('header'))
    }
    expect(await beside(2)).toContain('Time passed')
    expect(screen.getAllByRole('note').map(plain)).toContain('The time passed, so craftsmen no longer see it. Call the customer, then assign or cancel it.')
    cleanup()
    expect(await beside(3)).toContain('Open since yesterday')
    cleanup()
    // This one is longer than the header of a phone, and the note has it anyway.
    expect(await beside(4)).toContain(isWide ? 'No craftsman for 34 min' : 'Waiting for a craftsman')
    expect(screen.getAllByRole('note').map(plain)).toContain('No craftsman for 34 min. Call a craftsman and assign it.')
  })

  it('needs somebody when its craftsman was suspended, as they cannot see it any more', async () => {
    const suspended = { craftsman: { rating_avg: 4.9, rating_count: 86, completed_jobs: 128, profile: { status: 'suspended' } } }
    office.db.services.push(service(2, 'accepted', suspended), service(3, 'accepted'))
    await openPage('/admin/orders')
    expect(plain(await findRow(request(1002)))).toContain('Craftsman suspended')
    expect(screen.queryByText(request(1003), { exact: false })).toBeNull()
    cleanup()
    await open(2)
    expect(screen.getAllByRole('note').map(plain)).toContain('Their account is suspended, so they can’t see the request any more. Call the customer, and decide what happens to it.')
    expect(plain(screen.getByRole('heading', { name: (name) => name.includes(request(1002)), level: isWide ? 2 : 1 }).closest('header'))).toContain('Craftsman suspended')
    expect(button('Move it to another craftsman')).toBeTruthy()
  })

  it('has all of one that is over', async () => {
    office.db.services.push(service(2, 'completed', {
      quotes: [{ id: 1, quote_cents: 350_000, created_at: ago(7) }, { id: 2, quote_cents: 35_000, created_at: ago(6) }],
      review: { stars: 5, comment: 'جه في ميعاده', reply: 'تسلمي' }, complaints: [{ id: uuid(77), kind: 'overcharged', created_at: ago(1) }],
    }))
    await open(2)
    const text = plain(document.body)
    for (const part of ['حنفية المطبخ بتنقط', 'Agreed priceEGP 350', 'Before the changeEGP 3,500', 'The workتغيير الخلاط كله', 'جه في ميعاده', 'تسلمي', 'منى أحمد', 'محمد عبد الرحيم', 'شارع المدارس']) {
      expect(text).toContain(part)
    }
    expect(screen.getByRole('img', { name: '5 stars' })).toBeTruthy()
    expect(events()).toEqual(['The customer asked', 'محمد عبد الرحيم accepted', 'Price EGP 3,500', 'Changed to EGP 350', 'The customer agreed', 'Job done'])
    expect(screen.getByRole('link', { name: 'Asked for more money' }).getAttribute('href')).toContain(`/admin/complaints/${uuid(77)}`)
    expect([button('Cancel request'), button('Assign a craftsman')]).toEqual([null, null])
  })

  it('says why Laffa called one off', async () => {
    office.db.services.push(service(2, 'cancelled', {
      cancel_reason: { reason: 'مفيش صنايعي' }, history: [move(null, 'pending', { actor_id: 'c-1', created_at: ago(9) }), move('pending', 'cancelled', { created_at: ago(2) })],
    }))
    await open(2)
    expect(events()).toEqual(['The customer asked', 'Laffa cancelledReason: مفيش صنايعي'])
  })
})
