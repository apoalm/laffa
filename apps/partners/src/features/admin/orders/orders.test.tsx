// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, openPage, press, refuse, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { ADMIN, ago, createOffice, order, prescription, quoted, step, untaken, uuid } from './test-kit'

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
  screenSize.isWide = true
  office = createOffice()
  mocks.client.current = office.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  vi.useRealTimers()
  cleanup()
  toast.dismiss()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2068\u2069]/g, '')
const open = (n: number) => openPage(`/admin/orders/${uuid(n)}`)
const button = (name: string) => screen.queryByRole('button', { name })
const dialog = (name: string) => screen.findByRole('dialog', { name })
const inside = (sheet: HTMLElement, name: string) => userEvent.click(within(sheet).getByRole('button', { name }))
const tab = (name: string) => screen.getByRole('radio', { name })
const rows = () => screen.queryAllByRole('link', { name: /^Order #/ }).map((link) => plain(link)?.match(/#\d+/)?.[0])
const chatLog = () => screen.findByRole('log', { name: 'Chat' })
const lines = async () => {
  const log = await chatLog()
  return within(log).getAllByRole('listitem').filter((one) => one.parentElement?.parentElement === log).map(plain)
}
/** A phone has them in a tab. */
const showDetails = async () => {
  if (!screenSize.isWide) await userEvent.click(await screen.findByRole('tab', { name: 'Details' }))
}
const message = (id: string, author: 'customer' | 'pharmacy', body: string, minutes: number): Record<string, unknown> => ({ id, author, body, photo_path: null, created_at: ago(minutes) })
const events = () => [...document.querySelectorAll('[data-event]')].map((one) => plain(one))

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows the prescription of an order', async () => {
    office.db.orders.push(order(1, 'pending', {
      note: null, private_note: { note: 'للأطفال' },
      items: [{ id: 1, name: 'Augmentin', pieces: 1, grams: null, options: [], line_total_cents: 25_200, position: 1, prescription_path: 'prescription/1.webp' }],
    }), order(2, 'pending'))
    await open(1)
    expect((await screen.findByRole('button', { name: 'Enlarge Prescription' })).querySelector('img')?.src).toBe('https://private.test/rx.webp')
    expect(screen.getByText('للأطفال')).toBeTruthy()
    // That is for the pharmacy to do.
    expect(screen.queryByText('Check it before you accept.')).toBeNull()
    cleanup()
    await open(2)
    await screen.findByText('What happened')
    expect(screen.queryByRole('button', { name: 'Enlarge Prescription' })).toBeNull()
  })

  it('opens with the orders that need an admin, and counts them in the navigation', async () => {
    office.db.orders.push(untaken(1, 14), order(2, 'pending', { created_at: ago(11) }), order(3, 'pending'), order(4, 'picked_up'), order(5, 'delivered'))
    const page = await openPage('/admin')
    await waitFor(() => expect(rows()).toEqual(['#1001', '#1002']))
    expect(page.href()).toBe('/admin/orders?tab=help')
    expect(plain(row('Order #1001'))).toContain('No driver for 14 min')
    expect(plain(row('Order #1001'))).toContain('Grills 1 to El Hamra')
    expect(plain(row('Order #1001'))).toContain('منى أحمد · El Qusiya')
    expect(plain(row('Order #1002'))).toContain('No answer from the store for 11 min')
    expect(tab('Need you 2').getAttribute('aria-checked')).toBe('true')
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /^Orders ?2 orders need you$/ })).toBeTruthy()

    await userEvent.click(tab('In progress 2'))
    await waitFor(() => expect(rows()).toEqual(['#1003', '#1004']))
    await userEvent.click(tab('Finished'))
    await waitFor(() => expect(rows()).toEqual(['#1005']))
    expect(plain(row('Order #1005'))).toContain('Delivered')
  })

  it('has prescriptions among them, and says which pharmacy does not answer', async () => {
    office.db.orders.push(untaken(1, 12))
    office.db.prescriptions.push(
      prescription(2, { created_at: ago(14) }), prescription(3, { created_at: ago(9) }),
      // The pharmacy did its part, however long the customer takes.
      prescription(4, { created_at: ago(80), ...quoted(70) }),
      prescription(5, { status: 'rejected', closed_at: ago(3) }), prescription(6, { ...quoted(130), status: 'expired', closed_at: ago(10) }), prescription(9, { status: 'expired', closed_at: ago(10) }),
      prescription(7, { status: 'cancelled', closed_at: ago(3) }), prescription(8, { ...quoted(20), status: 'declined', closed_at: ago(3) }),
    )
    await openPage('/admin/orders')
    expect(plain(await findRow('Prescription #1002'))).toMatch(/^Prescription #1002 Customer waiting for 14 min Pharmacy 2 to El Hamra منى أحمد · El Qusiya$/)
    expect(tab('Need you 2')).toBeTruthy()
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /^Orders ?2 orders need you$/ })).toBeTruthy()
    await userEvent.click(tab('In progress 2'))
    expect(plain(await findRow('Prescription #1003'))).toContain('Waiting for the store')
    expect(plain(row('Prescription #1004'))).toContain('With customer')
    await userEvent.click(tab('Finished'))
    expect(plain(await findRow('Prescription #1005'))).toContain('The pharmacy declined')
    expect(plain(row('Prescription #1006'))).toContain('Quote expired')
    expect(plain(row('Prescription #1009'))).toContain('Stopped, no quote')
    expect(plain(row('Prescription #1007'))).toContain('Cancelled')
    expect(plain(row('Prescription #1008'))).toContain('Customer said no')
  })

  it('shows a prescription that waits, with both phones, and nothing to change it', async () => {
    office.db.prescriptions.push(prescription(2, { created_at: ago(14) }))
    await open(2)
    await screen.findByRole('heading', { name: 'Prescription #1002', level: isWide ? 2 : 1 })
    await waitFor(() => expect(screen.getAllByRole('note').map(plain)).toContain('Customer waiting for 14 min. Call the pharmacy.'))
    expect(await lines()).toEqual([expect.stringMatching(/^منى أحمدلو مفيش كلّموني/)])
    expect(screen.getByText('You can only read. To step in, call either side.')).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    await showDetails()
    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(expect.arrayContaining(['tel:0880000002', 'tel:+201000000001']))
    await press('Prescription 2')
    await userEvent.click((await screen.findAllByRole('button', { name: 'Enlarge Prescription 2' }))[0]!)
    await userEvent.click(within(await dialog('Prescription 2')).getByRole('button', { name: 'Close' }))
    expect(events()).toEqual([expect.stringMatching(/The customer sent the prescription$/)])
    for (const name of ['Cancel order', 'Decline', 'Write a quote', 'Assign a driver']) expect(button(name)).toBeNull()
    expect(office.writes()).toEqual([])
  })

  it('shows the quote, what happened, and why the pharmacy could not help', async () => {
    office.db.prescriptions.push(
      prescription(2, { created_at: ago(90), ...quoted(20) }), prescription(3, { status: 'rejected', status_reason: 'الصورة مش واضحة', closed_at: ago(3) }),
    )
    await open(2)
    await screen.findByText('Panadol')
    expect(plain(screen.getByText(/Brufen 400/).closest('s'))).toBe('Not available: Brufen 400')
    expect(screen.queryByText(/Customer waiting/)).toBeNull()
    await showDetails()
    expect(events()).toEqual([expect.stringMatching(/The customer sent the prescription$/), expect.stringMatching(/The pharmacy sent a quote of EGP 281Takes 25 min to prepare$/)])
    cleanup()
    await open(3)
    await chatLog()
    await showDetails()
    expect(events().at(-1)).toMatch(/The pharmacy declinedReason: الصورة مش واضحة$/)
  })

  it('says who waits for whom, for every message until there is an order', async () => {
    office.db.prescriptions.push(
      // A later question, a promise without a quote, and a question after the quote.
      prescription(2, { created_at: ago(60), first_reply_at: ago(50), waiting_since: ago(12), last_message_at: ago(12) }),
      prescription(3, { created_at: ago(60), first_reply_at: ago(35), waiting_since: null, last_message_at: ago(35), closes_at: ago(-85) }),
      prescription(4, { created_at: ago(60), ...quoted(40), waiting_since: ago(11), last_message_at: ago(11), closes_at: null }),
      prescription(5, { created_at: ago(60), first_reply_at: ago(20), waiting_since: null, last_message_at: ago(20), closes_at: ago(-100) }),
    )
    await openPage('/admin/orders')
    expect(plain(await findRow('Prescription #1002'))).toContain('Customer waiting for 12 min')
    expect(plain(row('Prescription #1003'))).toContain('No quote, and quiet for 35 min')
    expect(plain(row('Prescription #1004'))).toContain('Customer waiting for 11 min')
    expect(tab('In progress 1')).toBeTruthy()
    // The answer takes it off the list.
    await change(() => Object.assign(office.db.prescriptions[0]!, { waiting_since: null, last_message_at: ago(0) }))
    await waitFor(() => expect(tab('In progress 2')).toBeTruthy(), { timeout: 4000 })
  })

  it('reads the whole chat with its names, and what was not sent', async () => {
    office.db.prescriptions.push(prescription(2, {
      created_at: ago(30), ...quoted(10), waiting_since: null,
      messages: [message('a', 'pharmacy', 'أهلا', 25), message('b', 'customer', 'تمام', 24)],
      blocked: [{ id: 'x', author: 'pharmacy', body: 'كلمنا 0882331234', created_at: ago(20) }],
      past: [{ quoted_at: ago(15), items: [{ name: 'Otrivin', pieces: 1, price_cents: 4800 }], prep_minutes: 20, note: null }], delivery_fee_cents: 1500,
    }))
    await open(2)
    const said = await lines()
    expect(said[1]).toMatch(/^Pharmacy 2أهلا/)
    expect(said[2]).toMatch(/^منى أحمدتمام/)
    expect(said[3]).toMatch(/^The pharmacy tried to send a number or link, .*كلمنا 0882331234It wasn’t sent\.$/)
    // All of a quote that was replaced, and not only its price.
    expect(said[4]).toMatch(/Replaced.*Otrivin.*Total.*EGP 63/)
    expect(said[5]).toMatch(/Augmentin 1g.*Total.*EGP 296/)
    expect(office.writes()).toEqual([])
  })

  it('shows everything about an order that is over in one place', async () => {
    const times = { created_at: ago(90), first_reply_at: ago(85), quoted_at: ago(70), closed_at: ago(60), past: [{ quoted_at: ago(80), items: [{ name: 'A', pieces: 1, price_cents: 30_000 }], prep_minutes: 15 }] }
    office.db.prescriptions.push(prescription(2, { ...quoted(70), ...times, status: 'accepted', order: { status: 'delivered', delivery_fee_cents: 1500, history: [{ to_status: 'delivered', created_at: ago(5) }] }, past: [{ ...times.past[0], note: null }] }))
    office.db.orders.push(order(2, 'delivered', {
      items_total_cents: 28_100, store_review: { stars: 5 }, driver_review: { stars: 4 }, complaints: [{ id: uuid(77), created_at: ago(1) }],
      prescription: { customer_note: 'علبة', ...times, images: [{ image_path: 'prescription/1.webp', position: 0 }] },
    }))
    await open(2)
    await screen.findByText('What happened')
    expect(events().map((one) => one?.replace(/^.*?(The|New|منى|محمود)/, '$1')).slice(0, 5)).toEqual([
      'The customer sent the prescription', 'The pharmacy’s first reply', expect.stringMatching(/^The pharmacy sent a quote of EGP 300/), expect.stringMatching(/^New quote, EGP 281/), 'The customer accepted',
    ])
    expect(screen.getByRole('img', { name: '5 stars' })).toBeTruthy()
    expect(screen.getByRole('img', { name: '4 stars' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open complaint' }).getAttribute('href')).toContain(`/admin/complaints/${uuid(77)}`)
    if (!isWide) await userEvent.click(screen.getByRole('tab', { name: 'Chat' }))
    expect((await lines()).at(-1)).toMatch(/^Delivered, /)
  })

  it('has no chat for an order from a cart, and no box without a rating', async () => {
    office.db.orders.push(order(1, 'delivered'))
    await open(1)
    await screen.findByText('What happened')
    expect(screen.queryByRole('log')).toBeNull()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByText('Rating and complaint')).toBeNull()
  })

  it('goes on with the order once the customer accepts, and tells how it began', async () => {
    office.db.prescriptions.push(prescription(2, { created_at: ago(30), ...quoted(20) }))
    await open(2)
    await screen.findByText('Panadol')
    const times = { created_at: ago(30), first_reply_at: ago(20), quoted_at: ago(20), closed_at: ago(0), past: [] }
    await change(() => {
      Object.assign(office.db.prescriptions[0]!, { status: 'accepted', closed_at: ago(0) })
      office.db.orders.push(order(2, 'accepted', {
        items_total_cents: 28_100, prescription: { customer_note: 'لو مفيش كلّموني', ...times, images: [{ image_path: 'prescription/1.webp', position: 0 }] },
      }))
    })
    await screen.findByRole('heading', { name: 'Order #1002', level: isWide ? 2 : 1 })
    // Whoever read the chat goes on with it, and has the rest in the other tab.
    await showDetails()
    await screen.findByText('What happened')
    expect(events()).toEqual([
      expect.stringMatching(/The customer sent the prescription$/), expect.stringMatching(/The pharmacy sent a quote of EGP 281Takes 20 min to prepare$/), expect.stringMatching(/The customer accepted$/),
    ])
    expect(button('Cancel order')).toBeTruthy()
  })

  it('finds a prescription by its number, and only once when it is an order', async () => {
    office.db.prescriptions.push(prescription(2, { status: 'expired', closed_at: ago(3) }), prescription(3, { ...quoted(9), status: 'accepted', closed_at: ago(3) }))
    office.db.orders.push(order(3, 'delivered'))
    await openPage('/admin/orders?number=1002')
    await findRow('Prescription #1002')
    cleanup()
    await openPage('/admin/orders?number=1003')
    await findRow('Order #1003')
    expect(screen.queryByRole('link', { name: /^Prescription #/ })).toBeNull()
  })

  it('shows an order as soon as it waited too long, without a reload', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    office.db.orders.push(order(1, 'pending', { created_at: ago(9.2) }))
    await openPage('/admin/orders')
    await screen.findByText('Nothing needs you')
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    await findRow('Order #1001')
    expect(tab('Need you 1')).toBeTruthy()
  })

  it('counts from the time when drivers were offered it again', async () => {
    office.db.orders.push(order(1, 'accepted', { created_at: ago(90), offer: { created_at: ago(3) } }))
    await openPage('/admin/orders?tab=active')
    expect(plain(await findRow('Order #1001'))).toContain('Waiting for a driver')
    expect(tab('Need you')).toBeTruthy()
  })

  it('hears of a new order', async () => {
    await openPage('/admin/orders?tab=active')
    await screen.findByText('No orders in progress')
    await change(() => office.db.orders.push(order(1, 'pending')))
    await findRow('Order #1001')
  })

  it('has what Laffa pays of it', async () => {
    office.db.orders.push(order(1, 'driver_assigned', { payment: { cash_due_cents: 20_700 } }))
    await open(1)
    expect(plain((await screen.findByText('Laffa pays (coupon and balance)')).parentElement!)).toBe('Laffa pays (coupon and balance)EGP 60')
  })

  it('finds an order by its number, in whatever tab it is', async () => {
    office.db.orders.push(untaken(1, 14), order(2, 'delivered'))
    const page = await openPage('/admin/orders')
    await findRow('Order #1001')
    const box = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search by order or request number' })
    // Letters are not taken, and Arabic digits are.
    await userEvent.type(box, '#١0a02')
    expect(box.value).toBe('1002')
    await findRow('Order #1002')
    expect(rows()).toEqual(['#1002'])
    expect(page.href()).toContain('number=1002')
    await userEvent.clear(box)
    await findRow('Order #1001')
    await userEvent.type(box, '77')
    await screen.findByText('No order has this number')
    // A tab ends the search.
    await userEvent.click(tab('Finished'))
    await findRow('Order #1002')
    expect(box.value).toBe('')
  })

  it.each([
    ['pending', ['Cancel order']],
    ['accepted', ['Assign a driver', 'Cancel order']],
    ['driver_assigned', ['Give it back to the drivers', 'Move it to another driver', 'Cancel order']],
    ['picked_up', ['Delivered to the customer', 'Customer didn’t receive it']],
    ['delivered', []], ['failed', []], ['cancelled', []], ['rejected', []],
  ])('offers what an admin may do with an order that is %s', async (status, expected) => {
    office.db.orders.push(order(1, status))
    await open(1)
    await screen.findByText('What happened')
    const all = ['Assign a driver', 'Give it back to the drivers', 'Move it to another driver', 'Cancel order', 'Delivered to the customer', 'Customer didn’t receive it']
    expect(all.filter(button)).toEqual(expected)
  })

  it('has everybody to call, the money and what happened', async () => {
    office.db.orders.push(order(1, 'driver_assigned', { note: 'رنّ عليا' }))
    await open(1)
    await screen.findByText('What happened')
    const call = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
    expect(call('Call the store, Grills 1')).toBe('tel:0880000001')
    expect(call('Call the customer, منى أحمد')).toBe('tel:+201000000001')
    expect(call('Call the driver, محمود سيد')).toBe('tel:+201000000002')
    const text = plain(document.body)
    for (const part of ['On the way to the store', 'شارع الجيش', 'El Hamra, شارع المدارس, Floor 3', 'Landmark: قدام الصيدلية', 'رنّ عليا', '1 item']) expect(text).toContain(part)
    for (const part of ['The driver pays the storeEGP 252', 'The driver collectsEGP 267', 'Delivery feeEGP 15']) expect(text).toContain(part)
    expect(text).not.toContain('Laffa pays')
    expect(events()).toEqual([
      expect.stringContaining('The customer ordered'),
      expect.stringContaining('The store accepted, 20 min to prepare'),
      expect.stringContaining('محمود سيد took the order'),
    ])
  })

  it('says what to do about an order that nobody takes', async () => {
    office.db.orders.push(untaken(1, 14))
    await open(1)
    expect(plain(await screen.findByRole('note'))).toBe('No driver for 14 min. Call a driver and assign it.')
  })

  it('says what to do about a store that does not answer', async () => {
    office.db.orders.push(order(1, 'pending', { created_at: ago(11) }))
    await open(1)
    expect(plain(await screen.findByRole('note'))).toBe('No answer from the store for 11 min. Call the store. If it won’t answer, cancel the order.')
  })

  it('needs somebody when its driver was suspended, as they cannot see it any more', async () => {
    const suspended = { driver: { status: 'suspended' } }
    office.db.orders.push(order(1, 'driver_assigned', suspended), order(2, 'picked_up', suspended), order(3, 'driver_assigned'), order(4, 'delivered', suspended))
    await openPage('/admin/orders')
    expect(plain(await findRow('Order #1001'))).toContain('Driver suspended')
    expect(rows()).toEqual(['#1001', '#1002'])
    cleanup()
    const notes = () => screen.getAllByRole('note').map(plain)
    const header = (number: string) => plain(screen.getByRole('heading', { name: (name) => name.includes(number), level: isWide ? 2 : 1 }).closest('header'))
    await open(1)
    await screen.findByText('What happened')
    expect(notes()).toEqual(['Driver suspended. They can’t see the order any more. Call them first, then move it to another driver or give it back to the drivers.'])
    expect(header('#1001')).toContain('Driver suspended')
    expect(button('Move it to another driver') && button('Give it back to the drivers')).toBeTruthy()
    cleanup()
    // The store is paid, so all that is left is to close it, as the second note says.
    await open(2)
    await screen.findByText('What happened')
    expect(notes()).toEqual(['Driver suspended. They can’t see the order any more.', expect.stringMatching(/^The driver paid the store.*close it yourself\.$/)])
    expect(button('Delivered to the customer') && button('Customer didn’t receive it')).toBeTruthy()
    cleanup()
    // Nothing is left to do about one that is over.
    await open(4)
    await screen.findByText('What happened')
    expect(screen.queryAllByRole('note')).toEqual([])
    expect(header('#1004')).not.toContain('Driver suspended')
  })

  it.each(['back with the drivers', 'with another driver'])('is fine again %s', async (where) => {
    office.db.orders.push(order(1, 'driver_assigned', { driver: { status: 'suspended' } }))
    await open(1)
    await screen.findByText(/^Driver suspended\. /)
    if (where === 'with another driver') {
      await press('Move it to another driver')
      const sheet = await dialog('Assign to whom?')
      await userEvent.click(await within(sheet).findByRole('radio', { name: 'حسن علي' }))
      await inside(sheet, 'Assign order')
      await screen.findByText(/حسن علي.? has the order now\./)
    } else {
      await press('Give it back to the drivers')
      await inside(await screen.findByRole('dialog'), 'Give it back to the drivers')
      await screen.findByText('The order is back with the drivers.')
    }
    await waitFor(() => expect(screen.queryByText(/Driver suspended/)).toBeNull())
  })

  it('needs somebody when its store was suspended, until the order has left it', async () => {
    const suspended = { store: { merchant: { status: 'suspended' } } }
    office.db.orders.push(
      order(1, 'pending', suspended), order(2, 'accepted', suspended), order(3, 'driver_assigned', suspended), order(4, 'picked_up', suspended), order(5, 'accepted'),
    )
    await openPage('/admin/orders')
    expect(plain(await findRow('Order #1001'))).toContain('Store suspended')
    expect(rows()).toEqual(['#1001', '#1002', '#1003'])
    const NEW = 'Store suspended. It can’t see the order any more, so it can’t accept it. Call the customer, then cancel the order.'
    const TAKEN = 'Store suspended. It can’t see the order any more. Call the store and make sure it’s preparing the order. If it isn’t, cancel it.'
    for (const [n, note] of [[1, NEW], [2, TAKEN], [3, TAKEN]] as const) {
      cleanup()
      await open(n)
      await screen.findByText('What happened')
      expect(screen.getAllByRole('note').map(plain)).toEqual([note])
      const heading = screen.getByRole('heading', { name: (name) => name.includes(`#${1000 + n}`), level: isWide ? 2 : 1 })
      expect(plain(heading.closest('header'))).toContain('Store suspended')
      expect(screen.getByRole('link', { name: /^Call the store, / }).getAttribute('href')).toBe('tel:0880000001')
      expect(button('Cancel order')).toBeTruthy()
    }
  })

  it('has the store to call before a driver goes there, whatever else is wrong', async () => {
    const store = { merchant: { status: 'suspended' } }
    office.db.orders.push({ ...untaken(1, 14), store }, order(2, 'driver_assigned', { store, driver: { status: 'suspended' } }), order(3, 'picked_up', { store, driver: { status: 'suspended' } }))
    const notes = async (n: number) => {
      cleanup()
      await open(n)
      await screen.findByText('What happened')
      return screen.getAllByRole('note').map((note) => plain(note)?.split('. ')[0])
    }
    expect(await notes(1)).toEqual(['Store suspended', 'No driver for 14 min'])
    expect(await notes(2)).toEqual(['Store suspended', 'Driver suspended'])
    // It is paid, and has nothing left to do.
    expect(await notes(3)).toEqual(['Driver suspended', 'The driver paid the store, so it can’t be cancelled'])
  })

  it.each(['pending', 'accepted', 'driver_assigned'])('proposes the suspension as the reason to cancel an order that is %s', async (status) => {
    office.db.orders.push(order(1, status, { store: { merchant: { status: 'suspended' } } }))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    const sheet = await dialog('Why cancel this order?')
    expect(within(sheet).getByRole('radio', { name: 'Store suspended' }).getAttribute('aria-checked')).toBe('true')
    await inside(sheet, 'Cancel order')
    await waitFor(() => expect(office.writes()[0]?.body).toMatchObject({ p_reason: 'Store suspended', p_from_status: status }))
  })

  it.each([[3, true], [2, false]])('marks a customer who did not take %i orders: %s', async (failed, isMarked) => {
    office.db.failedBefore = failed
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await waitFor(() => expect(Boolean(screen.queryByText('Didn’t receive 3 orders before'))).toBe(isMarked))
  })

  it('gives an order to a driver', async () => {
    office.db.orders.push(untaken(1, 14))
    office.db.orders.push(order(2, 'picked_up'), order(3, 'driver_assigned'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    expect(plain(sheet)).toContain('pay the store EGP 252 from their own money.')
    await within(sheet).findByRole('radio', { name: 'حسن علي' })
    const drivers = within(sheet).getAllByRole('radio')
    expect(drivers.map((one) => one.getAttribute('aria-label'))).toEqual(['حسن علي', 'محمود سيد', 'عمر فتحي'])
    // Also one who is not available, or who has enough to do: the admin called them.
    expect(plain(sheet)).toContain('Available, has 0 of 2')
    expect(plain(sheet)).toContain('Available, has 2 of 2')
    expect(plain(sheet)).toContain('Not available, has 0 of 2')
    expect(within(sheet).getByRole('link', { name: 'Call عمر فتحي' }).getAttribute('href')).toBe('tel:+201000000002')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'عمر فتحي' }))
    await inside(sheet, 'Assign order')
    await screen.findByText(/عمر فتحي.? has the order now\./)
    expect(office.writes()).toEqual([{ path: 'rpc/assign_order', body: { p_order_id: uuid(1), p_driver_id: 'd-3' } }])
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(events().at(-1)).toContain('Laffa assigned it to عمر فتحي'))
  })

  it('reads the drivers again when one cannot take it any more', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    await userEvent.click(await within(sheet).findByRole('radio', { name: 'محمود سيد' }))
    office.db.answer = () => refuse('driver_not_available')
    office.db.drivers = office.db.drivers.filter(({ profile }) => profile.id !== 'd-1')
    await inside(sheet, 'Assign order')
    await screen.findByText('This driver can’t take the order. Choose another one.')
    await waitFor(() => expect(within(sheet).queryByRole('radio', { name: 'محمود سيد' })).toBeNull())
    // Nobody is chosen for the admin in their place.
    office.db.answer = null
    await inside(sheet, 'Assign order')
    expect(office.writes()).toHaveLength(1)
  })

  it('says when a center has nobody to give it to', async () => {
    office.db.drivers = []
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    await within(sheet).findByText('This center has no active drivers.')
    expect(within(sheet).queryByRole('button', { name: 'Assign order' })).toBeNull()
  })

  it('moves an order to another driver', async () => {
    office.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await screen.findByText('What happened')
    await press('Move it to another driver')
    const sheet = await dialog('Assign to whom?')
    await userEvent.click(await within(sheet).findByRole('radio', { name: 'حسن علي' }))
    // The one who has it is no choice.
    expect(within(sheet).queryByRole('radio', { name: 'محمود سيد' })).toBeNull()
    await inside(sheet, 'Assign order')
    await screen.findByText(/حسن علي.? has the order now\./)
    expect(office.writes()).toEqual([{ path: 'rpc/assign_order', body: { p_order_id: uuid(1), p_driver_id: 'd-2', p_from_driver_id: 'd-1' } }])
    await waitFor(() => expect(events().slice(-2)).toEqual([
      expect.stringContaining('Laffa took it back from محمود سيد'), expect.stringContaining('Laffa assigned it to حسن علي'),
    ]))
  })

  it('gives an order back to the drivers', async () => {
    office.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await screen.findByText('What happened')
    await press('Give it back to the drivers')
    const sheet = await screen.findByRole('dialog')
    expect(plain(sheet)).toContain('Take the order from محمود سيد?')
    await inside(sheet, 'Give it back to the drivers')
    await screen.findByText('The order is back with the drivers.')
    expect(office.writes()).toEqual([{ path: 'rpc/release_order', body: { p_order_id: uuid(1), p_from_driver_id: 'd-1' } }])
    await waitFor(() => expect(button('Assign a driver')).toBeTruthy())
  })

  it.each([['pending', 'The store doesn’t answer'], ['accepted', 'No driver is available']])(
    'cancels an order that is %s with a reason, and proposes the one that fits',
    async (status, reason) => {
      office.db.orders.push(order(1, status))
      await open(1)
      await screen.findByText('What happened')
      await press('Cancel order')
      const sheet = await dialog('Why cancel this order?')
      expect(within(sheet).getByRole('radio', { name: reason }).getAttribute('aria-checked')).toBe('true')
      expect(within(sheet).queryByRole('radio', { name: 'Store suspended' })).toBeNull()
      await inside(sheet, 'Cancel order')
      await screen.findByText('Order cancelled.')
      expect(office.writes()).toEqual([{ path: 'rpc/admin_cancel_order', body: { p_order_id: uuid(1), p_reason: reason, p_from_status: status } }])
      await waitFor(() => expect(events().at(-1)).toContain(`Laffa cancelledReason: ${reason}`))
    },
  )

  it('wants a whole reason if it is another one', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    const sheet = await dialog('Why cancel this order?')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Another reason' }))
    const box = within(sheet).getByLabelText('Write the reason')
    fireEvent.change(box, { target: { value: 'لأ' } })
    await inside(sheet, 'Cancel order')
    await within(sheet).findByText('Write a reason, 3 to 300 letters.')
    expect(office.writes()).toEqual([])
    fireEvent.change(box, { target: { value: 'الأصناف خلصت' } })
    await inside(sheet, 'Cancel order')
    await screen.findByText('Order cancelled.')
    expect(office.writes()[0]?.body).toMatchObject({ p_reason: 'الأصناف خلصت' })
  })

  it('closes an order for a driver who cannot', async () => {
    office.db.orders.push(order(1, 'picked_up'))
    await open(1)
    expect(plain(await screen.findByRole('note'))).toMatch(/^The driver paid the store, so it can’t be cancelled\./)
    await press('Delivered to the customer')
    const sheet = await dialog('Was the order really delivered?')
    await inside(sheet, 'Yes, delivered')
    await screen.findByText('Order closed.')
    expect(office.writes()).toEqual([{ path: 'rpc/mark_delivered', body: { p_order_id: uuid(1) } }])
    await waitFor(() => expect(events().at(-1)).toContain('Delivered to the customerRecorded by an admin'))
    // Their phone goes away with the order.
    expect(screen.queryByRole('link', { name: /^Call the driver/ })).toBeNull()
  })

  it('records that the customer did not take it, with the reason', async () => {
    office.db.orders.push(order(1, 'picked_up'))
    await open(1)
    await screen.findByText('What happened')
    await press('Customer didn’t receive it')
    const sheet = await dialog('Why didn’t the customer receive it?')
    // What a driver is told about their money is not for the admin.
    expect(plain(sheet)).not.toContain('repays you')
    await inside(sheet, 'Confirm not received')
    await within(sheet).findByText('Choose the reason.')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'The customer refused it' }))
    await inside(sheet, 'Confirm not received')
    await screen.findByText('Order closed.')
    expect(office.writes()).toEqual([{ path: 'rpc/mark_failed', body: { p_order_id: uuid(1), p_failure: 'refused' } }])
    await waitFor(() => expect(events().at(-1)).toContain('Reason: The customer refused itRecorded by an admin'))
  })

  it('lets go of a question when the order changed in the meantime', async () => {
    office.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    const sheet = await dialog('Why cancel this order?')
    // The driver picked it up, and nobody heard of it.
    office.db.orders[0]!.status = 'picked_up'
    await inside(sheet, 'Cancel order')
    await screen.findByText('This order has changed. Check its new status.')
    await waitFor(() => expect(button('Delivered to the customer')).toBeTruthy())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not take an order from a driver whom the admin did not see', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    await dialog('Assign to whom?')
    await change(() => Object.assign(office.db.orders[0]!, order(1, 'driver_assigned')))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(button('Move it to another driver')).toBeTruthy()
    expect(office.writes()).toEqual([])
  })

  it('chooses the driver whom the admin calls', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    const call = await within(sheet).findByRole('link', { name: 'Call حسن علي' })
    // A browser does not press the radio when somebody presses a link inside its label, and jsdom does.
    call.closest('label')!.addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(call)
    await inside(sheet, 'Assign order')
    await waitFor(() => expect(office.writes()[0]?.body).toMatchObject({ p_driver_id: 'd-2' }))
  })

  it('leaves the drivers where they are while the admin chooses', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    await within(sheet).findByRole('radio', { name: 'محمود سيد' })
    const names = () => within(sheet).getAllByRole('radio').map((one) => one.getAttribute('aria-label'))
    expect(names()).toEqual(['محمود سيد', 'حسن علي', 'عمر فتحي'])
    // Mahmoud takes another order, so he would be the last of the two now.
    await change(() => office.db.orders.push(order(2, 'driver_assigned')))
    await waitFor(() => expect(plain(sheet)).toContain('Available, has 1 of 2'))
    expect(names()).toEqual(['محمود سيد', 'حسن علي', 'عمر فتحي'])
    expect(within(sheet).getByRole('radio', { name: 'محمود سيد' }).getAttribute('aria-checked')).toBe('true')

    // The next time the best one is first, and nobody is proposed out of what was read before.
    await inside(sheet, 'Back')
    office.db.drivers.find(({ profile }) => profile.id === 'd-2')!.is_available = false
    await press('Assign a driver')
    const again = await dialog('Assign to whom?')
    await waitFor(() => expect(within(again).getByRole('radio', { name: 'محمود سيد' }).getAttribute('aria-checked')).toBe('true'))
    expect(within(again).getAllByRole('radio')[1]?.getAttribute('aria-label')).toBe('عمر فتحي')
  })

  it('keeps the answer in sight under a long list of drivers', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    const scrolls = (element: Element) => element.closest('.overflow-y-auto') !== null
    expect(scrolls(await within(sheet).findByRole('radio', { name: 'عمر فتحي' }))).toBe(true)
    expect(scrolls(within(sheet).getByRole('button', { name: 'Assign order' }))).toBe(false)
    expect(scrolls(within(sheet).getByRole('button', { name: 'Back' }))).toBe(false)
  })

  it('gives the focus back after the drivers', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Assign a driver')
    const sheet = await dialog('Assign to whom?')
    await within(sheet).findByRole('radio', { name: 'محمود سيد' })
    await inside(sheet, 'Back')
    await waitFor(() => expect(document.activeElement).toBe(button('Assign a driver')))
  })

  it('does not cancel an order that the store accepted in the meantime', async () => {
    office.db.orders.push(order(1, 'pending'))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    await dialog('Why cancel this order?')
    await change(() => Object.assign(office.db.orders[0]!, order(1, 'accepted')))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await screen.findByText('This order has changed. Check its new status.')
    expect(office.writes()).toEqual([])
    // The question does not come back by itself.
    await change(() => Object.assign(office.db.orders[0]!, order(1, 'pending')))
    await waitFor(() => expect(button('Assign a driver')).toBeNull())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('names what the admin saw, for a change that nobody heard of yet', async () => {
    office.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    await inside(await dialog('Why cancel this order?'), 'Cancel order')
    await waitFor(() => expect(office.writes()[0]?.body).toMatchObject({ p_from_status: 'driver_assigned', p_from_driver_id: 'd-1' }))
    // Its own change is no surprise.
    await screen.findByText('Order cancelled.')
    expect(screen.queryByText('This order has changed. Check its new status.')).toBeNull()
  })

  it('lets a press win over a number that is still being typed', async () => {
    office.db.orders.push(untaken(1, 14), order(2, 'delivered'))
    const page = await openPage('/admin/orders')
    await findRow('Order #1001')
    const box = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search by order or request number' })
    fireEvent.change(box, { target: { value: '1001' } })
    await userEvent.click(tab('Finished'))
    await findRow('Order #1002')
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
    expect(page.href()).toBe('/admin/orders?tab=done')
    fireEvent.change(box, { target: { value: '1001' } })
    await userEvent.click(row('Order #1002'))
    await screen.findByText('What happened')
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)))
    expect(page.path()).toBe(`/admin/orders/${uuid(2)}`)
  })

  it('asks about the open order again by itself, and says when it cannot', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    // Realtime says nothing.
    Object.assign(office.db.orders[0]!, order(1, 'driver_assigned'))
    await act(() => vi.advanceTimersByTimeAsync(16_000))
    await waitFor(() => expect(button('Move it to another driver')).toBeTruthy())
    office.db.broken = ['orders']
    await act(() => vi.advanceTimersByTimeAsync(16_000))
    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0))
  })

  it('says what became of a write after the admin left the order', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    let letGo = () => {}
    office.db.hold = new Promise((resolve) => (letGo = resolve))
    office.db.answer = () => refuse('order_changed')
    await press('Cancel order')
    await inside(await dialog('Why cancel this order?'), 'Cancel order')
    await waitFor(() => expect(office.writes()).toHaveLength(1))
    cleanup()
    await openPage('/admin/more')
    letGo()
    await screen.findByText('This order has changed. Check its new status.')
  })

  it('keeps the question while the connection is away', async () => {
    office.db.orders.push(order(1, 'accepted'))
    await open(1)
    await screen.findByText('What happened')
    await press('Cancel order')
    const sheet = await dialog('Why cancel this order?')
    office.db.answer = () => ({ status: 500, body: {} })
    await inside(sheet, 'Cancel order')
    await waitFor(() => expect(office.writes()).toHaveLength(1))
    expect(await dialog('Why cancel this order?')).toBeTruthy()
  })

  it('tells about an order that drivers and admins passed on', async () => {
    const history = [
      step(null, 'pending', { actor_id: 'c-1' }),
      step('pending', 'cancelled', { actor_id: 'c-1' }),
    ]
    office.db.orders.push(order(1, 'cancelled', { history }), order(2, 'failed', { history: [step('picked_up', 'failed', { driver_id: 'd-1', actor_id: ADMIN })] }))
    await open(1)
    await waitFor(() => expect(events().at(-1)).toContain('The customer cancelled'))
    cleanup()
    await open(2)
    await waitFor(() => expect(events().at(-1)).toContain('The customer didn’t receive itReason: The customer wasn’t thereRecorded by an admin'))
  })

  it('says that there is no such order', async () => {
    await open(9)
    await screen.findByText('This order doesn’t exist.')
  })

  it.each(['orders', 'platform_settings'])('does not say that nothing needs an admin if %s could not be read', async (path) => {
    office.db.orders.push(untaken(1, 14))
    office.db.broken = [path]
    await openPage('/admin/orders')
    await waitFor(() => expect(button('Try again')).toBeTruthy())
    expect(screen.queryByText('Nothing needs you')).toBeNull()
    office.db.broken = []
    await press('Try again')
    await findRow('Order #1001')
  })
})
