// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { chimes, resetSound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, findRow, heading, openPage, press, refuse, row, screenSize, stubBrowser } from '../dashboard/test-kit'
import { BROKEN, byLaffa, createDriver, order, report, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let driver: ReturnType<typeof createDriver>
const change = (work: () => void) =>
  act(async () => {
    work()
    driver.change()
  })

beforeAll(() => {
  stubBrowser()
  stubSound()
})
beforeEach(() => {
  screenSize.isWide = true
  resetSound()
  driver = createDriver()
  mocks.client.current = driver.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('driver'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2068\u2069]/g, '')
const BRING_BACK = /^Take the items back and get EGP\s252 from the store$/
const pay = () => plain(document.querySelector('[data-pay]'))
const open = (n: number) => openPage(`/driver/orders/${uuid(n)}`)
const button = (name: string) => screen.queryByRole('button', { name })
const dialog = (name: string | RegExp) => screen.findByRole('dialog', { name })
const confirm = async (sheet: HTMLElement, name: string) => userEvent.click(within(sheet).getByRole('button', { name }))

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('leads from the store to the customer', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    const page = await open(1)
    await screen.findByText('Go to the store', { selector: 'section *' })
    expect(pay()).toBe('Pay the storeCash at pickupEGP 252')
    expect(screen.getByRole('link', { name: 'Call the store, Grills 1' }).getAttribute('href')).toBe('tel:0880000001')
    expect(screen.getByText('شارع الجيش')).toBeTruthy()
    expect(screen.getByText('12 min left')).toBeTruthy()
    // The customer is there already, for a driver who wants to call first.
    expect(screen.getByRole('link', { name: 'Call the customer, منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(button('Delivered')).toBeNull()

    await press('I have the order')
    const paid = await dialog('Did you pay the store and get the order?')
    expect(plain(paid)).toContain('Confirm after you pay EGP 252 and get all the items.')
    expect(driver.writes()).toEqual([])
    await confirm(paid, 'Yes, I have it')
    await screen.findByText('Deliver it', { selector: 'section *' })
    expect(pay()).toBe('Collect from the customerCashEGP 267')
    expect(button('I can’t finish this order')).toBeNull()

    await press('Delivered')
    const got = await dialog(/^Did you get EGP\s267 from the customer\?$/)
    await confirm(got, 'Yes, delivered')
    await screen.findByText(/Order #1001 is delivered\. You earned EGP\s15\./)
    await waitFor(() => expect(page.path()).toBe('/driver/orders'))
    expect(driver.writes().map(({ path }) => path)).toEqual(['rpc/mark_picked_up', 'rpc/mark_delivered'])
    // The driver ended it, so nobody has to explain where it went.
    expect(screen.queryByText(/isn’t with you any more/)).toBeNull()
  })

  it('gets a sealed bag for a prescription, and is told nothing about what is in it', async () => {
    // As the database sends it to a driver.
    const rx = { has_prescription: true, note: null, items: [] }
    for (const status of ['driver_assigned', 'picked_up', 'delivered']) {
      driver.db.orders = [order(1, status, rx)]
      await open(1)
      expect(await screen.findByText('A sealed bag from the pharmacy')).toBeTruthy()
      expect(screen.getByText('The items are private. Check that the order number is on the bag.')).toBeTruthy()
      expect(screen.queryByText('Items')).toBeNull()
      expect(screen.queryByText(/0 items|prescription/i)).toBeNull()
      cleanup()
    }
    driver.db.orders = [order(1, 'driver_assigned')]
    await open(1)
    await screen.findByText('كفتة')
    expect(screen.queryByText('A sealed bag from the pharmacy')).toBeNull()
  })

  it('says what Laffa adds, until it did', async () => {
    driver.db.orders.push(order(1, 'driver_assigned', { payment: { cash_due_cents: 20_700 } }))
    await open(1)
    await screen.findByText('Go to the store', { selector: 'section *' })
    expect(plain(screen.getByText('Laffa adds to your wallet').parentElement)).toBe('Laffa adds to your walletEGP 60')
    cleanup()
    driver.db.orders[0] = order(1, 'delivered', { payment: { cash_due_cents: 20_700 } })
    await open(1)
    expect(plain((await screen.findByText('Laffa added to your wallet')).parentElement)).toBe('Laffa added to your walletEGP 60')
    expect(document.body.textContent).not.toMatch(/coupon|discount/i)
  })

  it('collects nothing when Laffa pays for all of it', async () => {
    driver.db.orders.push(order(1, 'picked_up', { payment: { cash_due_cents: 0 } }))
    await open(1)
    await screen.findByText('Deliver it', { selector: 'section *' })
    expect(pay()).toBe('Nothing to collectLaffa paid for it')
    await press('Delivered')
    const sheet = await dialog('Did you hand over the items?')
    expect(plain(sheet)).toContain('The customer pays nothing. You can’t undo it.')
    await confirm(sheet, 'Yes, delivered')
    await waitFor(() => expect(driver.writes().map(({ path }) => path)).toEqual(['rpc/mark_delivered']))
  })

  it('says nothing of Laffa when the customer pays all of it', async () => {
    driver.db.orders.push(order(1, 'picked_up'))
    await open(1)
    await screen.findByText('Deliver it', { selector: 'section *' })
    expect(screen.queryByText(/Laffa adds/)).toBeNull()
  })

  it('shows what to get, what was asked for, and where to bring it', async () => {
    driver.db.orders.push(order(1, 'picked_up'))
    await open(1)
    await screen.findByText('شارع المدارس')
    for (const text of ['كفتة', 'رنّ عليا']) expect(screen.getByText(text)).toBeTruthy()
    expect(plain(document.body)).toContain('Floor 3')
    expect(plain(document.body)).toContain('Landmark: قدام الصيدلية')
    const map = screen.getByRole('link', { name: 'Open the map' })
    expect(map.getAttribute('href')).toBe('https://www.google.com/maps/search/?api=1&query=27.44,30.81')
    expect(map).toMatchObject({ target: '_blank', rel: 'noreferrer' })
  })

  it('puts what the store hands over before the customer, where there is room for one column', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    const item = await screen.findByText('كفتة')
    const customer = screen.getByText('منى أحمد')
    const isBefore = Boolean(item.compareDocumentPosition(customer) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(isBefore).toBe(!isWide)
    expect(screen.getByText('1 item')).toBeTruthy()
  })

  it('has no map if the customer did not share a place', async () => {
    driver.db.orders.push(order(1, 'picked_up', { contact: { phone: '+201000000001', street: 'شارع المدارس', landmark: null, floor: null, latitude: null, longitude: null } }))
    await open(1)
    await screen.findByText('شارع المدارس')
    expect(screen.queryByRole('link', { name: 'Open the map' })).toBeNull()
    expect(document.body.textContent).not.toMatch(/Floor|Landmark/)
  })

  it('does not let a driver pay for an order that an admin took back', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await waitFor(() => expect(button('I have the order')).toBeTruthy())
    await press('I have the order')
    const sheet = await dialog('Did you pay the store and get the order?')
    // Realtime does not tell about it: the driver may not read the order any more.
    driver.db.orders[0]!.driver_id = null
    await confirm(sheet, 'Yes, I have it')
    await screen.findByText('This order isn’t with you.')
    await screen.findByText('Order #1001 isn’t with you any more.')
    // Without a connection the page knows nothing new, and must not go back to what it read before.
    driver.db.answerRead = (path) => (path === 'orders' ? BROKEN : undefined)
    await change(() => {})
    await screen.findByText('Not connected.')
    expect(document.body.textContent).not.toMatch(/منى|0000 0001|شارع المدارس/)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    [false, 'This store doesn’t take items back. Laffa repays you EGP 252 into your wallet.'],
    [true, 'You take the items back to the store, and it repays you EGP 252.'],
  ])('asks why the customer did not take it, and says who repays: returnable %s', async (isReturnable, text) => {
    driver.db.orders.push(order(1, 'picked_up', { is_returnable: isReturnable }))
    const page = await open(1)
    await waitFor(() => expect(button('Customer didn’t receive it')).toBeTruthy())
    await press('Customer didn’t receive it')
    const sheet = await dialog('Why didn’t the customer receive it?')
    expect(plain(sheet)).toContain(text)
    await confirm(sheet, 'Confirm not received')
    await within(sheet).findByText('Choose the reason.')
    expect(driver.writes()).toEqual([])
    await userEvent.click(within(sheet).getByRole('radio', { name: 'The customer wasn’t there' }))
    await confirm(sheet, 'Confirm not received')
    await waitFor(() => expect(driver.writes()).toEqual([{ path: 'rpc/mark_failed', body: { p_order_id: uuid(1), p_failure: 'absent' } }]))
    if (isReturnable) await screen.findByText(BRING_BACK)
    else await waitFor(() => expect(page.path()).toBe('/driver/orders'))
  })

  it('keeps an order until its store has the items back', async () => {
    driver.db.orders.push(order(1, 'failed', { is_returnable: true, failure: 'refused' }))
    await open(1)
    await screen.findByText(BRING_BACK)
    expect(screen.getByText('Before you leave, have the store press “Items are back”.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Call the store, Grills 1' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /^Call the customer/ })).toBeNull()
    expect(document.body.textContent).not.toContain('منى')
    expect(screen.getByText('The customer refused it')).toBeTruthy()
    // Nothing for the driver to press: the store confirms.
    expect(document.querySelector('[data-pay]')).toBeNull()
    await change(() => void (driver.db.orders[0]!.returned_at = '2026-12-24T13:00:00Z'))
    await waitFor(() => expect(screen.queryByText(BRING_BACK)).toBeNull())
    expect(screen.getByText('You got back')).toBeTruthy()
    expect(screen.queryByText(/any more/)).toBeNull()
  })

  describe('when the store does not repay', () => {
    const back = (more: object = {}) => order(1, 'failed', { is_returnable: true, failure: 'refused', ...more })

    it('sends a report, and waits for the answer', async () => {
      driver.db.orders.push(back())
      await open(1)
      await screen.findByText(BRING_BACK)
      await press('The store didn’t repay me')
      const sheet = await dialog('The store didn’t repay you?')
      await confirm(sheet, 'Send to Laffa')
      await within(sheet).findByText('Tell us what happened, in 3 to 1000 letters.')
      expect(driver.writes()).toEqual([])
      await userEvent.type(within(sheet).getByRole('textbox', { name: 'What happened?' }), 'استلم الأصناف ومش راضي')
      await confirm(sheet, 'Send to Laffa')
      await screen.findByText('Got it. We’ll answer you here.')
      expect(driver.writes()).toEqual([{ path: 'rpc/report_unpaid_return', body: { p_order_id: uuid(1), p_description: 'استلم الأصناف ومش راضي' } }])
      await screen.findByText('In review')
      expect(screen.getByText('استلم الأصناف ومش راضي')).toBeTruthy()
      expect(button('The store didn’t repay me')).toBeNull()
      // The items still have to go back.
      expect(screen.getByText(BRING_BACK)).toBeTruthy()
    })

    it('shows the answer, and lets the driver write again', async () => {
      driver.db.orders.push(back({ complaints: [report(1, { status: 'rejected', resolution: 'المحل بيقول إنه دفع' })] }))
      await open(1)
      await screen.findByText('Rejected')
      expect(screen.getByText('المحل بيقول إنه دفع')).toBeTruthy()
      expect(button('The store didn’t repay me')).toBeTruthy()
    })

    it('is over when Laffa repays it', async () => {
      driver.db.orders.push(
        back({
          returned_at: '2026-12-24T13:00:00Z', entries: [{ type: 'failed_order_compensation' }],
          complaints: [report(1, { status: 'resolved', resolution: 'رجعنالك فلوسك' })],
        }),
      )
      const page = await openPage('/driver/orders?tab=done')
      expect(plain(await findRow('Order #1001'))).toMatch(/Repaid by Laffa.*EGP 252/)
      await userEvent.click(row('Order #1001'))
      await screen.findByText('رجعنالك فلوسك')
      expect(screen.getByText('Resolved')).toBeTruthy()
      expect(screen.queryByText(BRING_BACK)).toBeNull()
      expect(button('The store didn’t repay me')).toBeNull()
      expect(page.path()).toBe(`/driver/orders/${uuid(1)}`)
    })
  })

  it('says when the report was there already, or the store paid', async () => {
    driver.db.orders.push(order(1, 'failed', { is_returnable: true, failure: 'refused' }))
    driver.db.answer = () => refuse('order_changed')
    await open(1)
    await screen.findByText(BRING_BACK)
    await press('The store didn’t repay me')
    const sheet = await dialog('The store didn’t repay you?')
    await userEvent.type(within(sheet).getByRole('textbox'), 'مش راضي')
    driver.db.orders[0]!.returned_at = '2026-12-24T13:00:00Z'
    await confirm(sheet, 'Send to Laffa')
    await screen.findByText('You got back')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tells a driver who cannot finish to call, before the store is paid', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await waitFor(() => expect(button('I can’t finish this order')).toBeTruthy())
    await press('I can’t finish this order')
    const sheet = await dialog('Can’t finish it?')
    expect(within(sheet).getByRole('link', { name: 'Contact customer support' }).getAttribute('href')).toBe('tel:19000')
  })

  it('explains it also without a number to call', async () => {
    mocks.getBootstrap.mockResolvedValue({ ...bootstrapFor('driver'), supportPhone: null })
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await waitFor(() => expect(button('I can’t finish this order')).toBeTruthy())
    await press('I can’t finish this order')
    const sheet = await dialog('Can’t finish it?')
    expect(within(sheet).queryByRole('link')).toBeNull()
    expect(within(sheet).getByRole('button', { name: 'Back' })).toBeTruthy()
  })

  it('says on every page that an admin gave them an order, until they open it', async () => {
    const page = await openPage('/driver/account')
    await screen.findByText('El Qusiya')
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await change(() => driver.db.orders.push(order(4, 'driver_assigned', byLaffa)))
    const bar = await screen.findByRole('region', { name: 'Laffa gave you order #1004' })
    expect(bar.textContent).toContain('Grills 4')
    expect(chimes()).toBe(1)
    await userEvent.click(within(bar).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(4)}`))
    expect(screen.queryByRole('region', { name: /^Laffa gave you/ })).toBeNull()
    cleanup()
    // One that they took themselves is no news.
    driver.db.orders = [order(5, 'driver_assigned')]
    await openPage('/driver/account')
    await screen.findByText('El Qusiya')
    expect(screen.queryByRole('region', { name: /^Laffa gave you/ })).toBeNull()
  })

  it('says when an admin cancels or takes away an order, wherever the driver is', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'), order(2, 'driver_assigned'), order(3, 'picked_up'))
    await openPage('/driver/account')
    await screen.findByText('El Qusiya')
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await change(() => void Object.assign(driver.db.orders[0]!, { status: 'cancelled', contact: null }))
    await screen.findByText('Laffa cancelled order #1001. Don’t go to the store.')
    expect(chimes()).toBe(1)
    await change(() => void (driver.db.orders[1]!.driver_id = 'user-2'))
    await screen.findByText('Order #1002 isn’t with you any more.')
    // Another phone of the driver, or an admin for them, brings the last one.
    await change(() => void Object.assign(driver.db.orders[2]!, { status: 'delivered', contact: null }))
    await waitFor(() => expect(screen.queryByText('You have 1 order')).toBeNull())
    expect(screen.queryByText(/#1003/)).toBeNull()
  })

  it('does not call a delivered order lost because it cannot be read', async () => {
    driver.db.orders.push(order(1, 'picked_up'))
    await open(1)
    await waitFor(() => expect(button('Delivered')).toBeTruthy())
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await press('Delivered')
    const sheet = await dialog(/^Did you get/)
    driver.db.answerRead = (path, query) => (path === 'orders' && query.id ? BROKEN : undefined)
    await confirm(sheet, 'Yes, delivered')
    await screen.findByText(/Order #1001 is delivered/)
    await change(() => {})
    expect(screen.queryByText(/any more/)).toBeNull()
    expect(chimes()).toBe(0)
  })

  it('finds out later what became of an order that it could not read', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await openPage('/driver/account')
    await screen.findByText('El Qusiya')
    driver.db.answerRead = (path, query) => (path === 'orders' && query.id ? BROKEN : undefined)
    await change(() => void Object.assign(driver.db.orders[0]!, { status: 'cancelled', contact: null }))
    await waitFor(() => expect(screen.queryByText('You have 1 order')).toBeNull())
    expect(screen.queryByText(/#1001/)).toBeNull()
    driver.db.answerRead = null
    await change(() => {})
    await screen.findByText('Laffa cancelled order #1001. Don’t go to the store.')
    await change(() => {})
    expect(screen.getAllByText(/Laffa cancelled order/)).toHaveLength(1)
  })

  it('takes the question about the store away when the order is cancelled', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await waitFor(() => expect(button('I have the order')).toBeTruthy())
    await press('I have the order')
    await dialog('Did you pay the store and get the order?')
    await change(() => void Object.assign(driver.db.orders[0]!, { status: 'cancelled', contact: null }))
    await screen.findByText('Laffa cancelled this order')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows a cancelled order as one to stay away from', async () => {
    driver.db.orders.push(order(1, 'cancelled'))
    await open(1)
    await screen.findByText('Laffa cancelled this order')
    expect(screen.getByText('Don’t go to the store, and don’t pay anything.')).toBeTruthy()
    expect(document.querySelector('[data-pay]')).toBeNull()
  })

  it('lists what is in hand with the next amount', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'), order(2, 'picked_up'), order(3, 'failed', { is_returnable: true, failure: 'absent' }))
    await openPage('/driver/orders')
    await findRow('Order #1001')
    expect(plain(row('Order #1001'))).toMatch(/Go to the store.*Grills 1.*to El Hamra.*Pay the store.*EGP 252/)
    expect(plain(row('Order #1002'))).toMatch(/Deliver it.*Collect from the customer.*EGP 267/)
    expect(plain(row('Order #1003'))).toMatch(/Take the items back.*The store repays you.*EGP 252/)
  })

  it('has no amount in the list when there is nothing to collect', async () => {
    driver.db.orders.push(order(1, 'picked_up', { payment: { cash_due_cents: 0 } }))
    await openPage('/driver/orders?tab=mine')
    await findRow('Order #1001')
    expect(plain(row('Order #1001'))).toMatch(/Nothing to collect/)
    expect(plain(row('Order #1001'))).not.toMatch(/EGP/)
  })

  it('lists what is over with what became of the money', async () => {
    driver.db.orders.push(
      order(1, 'delivered'), order(2, 'failed', { failure: 'absent' }),
      order(3, 'failed', { is_returnable: true, failure: 'absent', returned_at: '2026-12-24T13:00:00Z' }), order(4, 'cancelled'),
    )
    const page = await openPage('/driver/orders?tab=done')
    await findRow('Order #1001')
    expect(plain(row('Order #1001'))).toMatch(/Delivered.*You earned.*EGP 15/)
    expect(plain(row('Order #1002'))).toMatch(/Not received.*Repaid by Laffa.*EGP 252/)
    expect(plain(row('Order #1003'))).toMatch(/Returned.*You got back.*EGP 252/)
    expect(plain(row('Order #1004'))).toMatch(/Cancelled/)
    expect(plain(row('Order #1004'))).not.toMatch(/EGP/)
    await userEvent.click(row('Order #1001'))
    await screen.findByText('You collected')
    expect(page.href()).toBe(`/driver/orders/${uuid(1)}?tab=done`)
    expect(document.body.textContent).not.toMatch(/منى|\+2010/)
  })

  it('says that an order is not with them', async () => {
    await open(77)
    await screen.findByText('This order isn’t with you.')
  })

  it('keeps the question open when the answer got lost', async () => {
    driver.db.orders.push(order(1, 'driver_assigned'))
    await open(1)
    await waitFor(() => expect(button('I have the order')).toBeTruthy())
    await press('I have the order')
    const sheet = await dialog('Did you pay the store and get the order?')
    driver.db.answer = () => ({ status: 500, body: {} })
    await confirm(sheet, 'Yes, I have it')
    await screen.findByText('We couldn’t connect. Check your connection and try again.', undefined, { timeout: 9000 })
    driver.db.answer = () => ((driver.db.answer = null), refuse('order_changed'))
    await confirm(await dialog('Did you pay the store and get the order?'), 'Yes, I have it')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  }, 15_000)
})

it('goes on with the next order after one is delivered on a laptop', async () => {
  driver.db.orders.push(order(1, 'picked_up'), order(2, 'driver_assigned'))
  const page = await open(1)
  await waitFor(() => expect(button('Delivered')).toBeTruthy())
  await press('Delivered')
  await confirm(await dialog(/^Did you get EGP\s267 from the customer\?$/), 'Yes, delivered')
  await waitFor(() => expect(page.path()).toBe(`/driver/orders/${uuid(2)}`))
  await heading('Order #1002')
})
