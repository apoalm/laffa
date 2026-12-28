// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, findRow, heading, openPage, press, refuse, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createStore, order } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let db: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T10:25:00Z') })
  db = createStore()
  const driver = { driver_name: 'محمود سيد', driver_phone: '+201000000002', prep_minutes: 20, accepted_at: '2026-12-24T10:00:00Z' }
  db.tables.orders.push(
    order('new', 1042, 'pending', {
      note: 'بسرعة', items_original_cents: 32000, items_discount_cents: 4800, offer_discount_cents: 2000,
      items: [
        { id: 1, name: 'كفتة', pieces: 2, grams: null, options: [{ group: 'الحجم', name: 'كبير' }], line_total_cents: 19200, position: 1 },
        { id: 2, name: 'كباب', pieces: null, grams: 750, options: [], line_total_cents: 6000, position: 2 },
      ],
    }),
    order('newer', 1043, 'pending', { created_at: '2026-12-24T10:24:30Z' }),
    order('late', 1039, 'accepted', { prep_minutes: 20, accepted_at: '2026-12-24T10:00:00Z' }),
    order('soon', 1040, 'accepted', { prep_minutes: 30, accepted_at: '2026-12-24T10:07:00Z' }),
    order('coming', 1038, 'driver_assigned', driver),
    order('back', 1031, 'failed', { ...driver, failure: 'absent' }),
    order('done', 1030, 'delivered', driver),
    order('no', 1029, 'rejected', { status_reason: 'الأصناف خلصت' }),
    order('returned', 1028, 'failed', { ...driver, failure: 'refused', returned_at: '2026-12-24T09:00:00Z' }),
  )
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const numbers = () => within(screen.getByRole('main')).getAllByRole('link').flatMap((link) => /#(\d+)/.exec(link.textContent ?? '')?.[1] ?? [])

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('has the orders in three tabs', async () => {
    await openPage('/merchant/orders')
    await heading('Orders', 1)
    await findRow('Order #1042')
    expect(numbers()).toEqual(['1042', '1043'])
    expect(row('Order #1042').textContent).toContain('Waiting for you')
    expect(row('Order #1043').textContent).toContain('New')
    await userEvent.click(screen.getByRole('radio', { name: 'In progress 4' }))
    await findRow('Order #1039')
    expect(numbers()).toEqual(['1039', '1040', '1038', '1031'])
    expect(row('Order #1039').textContent).toContain('Should be ready')
    expect(row('Order #1040').textContent).toContain('Preparing, 12 min left')
    expect(row('Order #1038').textContent).toContain('Driver on the way')
    expect(row('Order #1031').textContent).toContain('Waiting to come back')
    await userEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    await findRow('Order #1030')
    expect(numbers()).toEqual(['1030', '1029', '1028'])
    expect(row('Order #1028').textContent).toContain('Returned')
  })

  it('shows everything about an order, and nothing the store may not know', async () => {
    await openPage('/merchant/orders/new')
    await heading('Order #1042', isWide ? 2 : 1)
    const text = () => document.body.textContent
    await screen.findByText('بسرعة')
    expect(screen.getByText('2 ×')).toBeTruthy()
    expect(screen.getByText('¾ kg')).toBeTruthy()
    expect(screen.getByText('الحجم: كبير')).toBeTruthy()
    expect(text()).toContain('EGP\u00A0320')
    expect(screen.getByText('Item offers')).toBeTruthy()
    expect(screen.getByText('Order offer')).toBeTruthy()
    expect(screen.getByText('The driver pays you').closest('div[data-pay]')?.textContent).toContain('EGP\u00A0252')
    for (const { query } of db.reads('orders')) expect(query.select).not.toMatch(/order_contacts|order_payments|customer_id/)
    expect(db.reads('order_contacts')).toEqual([])
  })

  it('shows the prescription before the pharmacy answers, and keeps it at hand after', async () => {
    const item = { pieces: 1, grams: null, options: [], line_total_cents: 18500 }
    const rx = {
      note: null, private_note: { note: 'للأطفال' },
      items: [
        { ...item, id: 1, name: 'Augmentin', position: 1, prescription_path: 'prescription/1.webp' },
        { ...item, id: 2, name: 'Panadol', position: 2, prescription_path: null },
      ],
    }
    db.tables.orders.push(order('rx', 1050, 'pending', rx), order('rx-on', 1051, 'accepted', { ...rx, prep_minutes: 20, accepted_at: '2026-12-24T10:20:00Z' }))
    await openPage('/merchant/orders/rx')
    const photo = await screen.findByRole('button', { name: 'Enlarge Prescription' })
    expect(photo.querySelector('img')?.src).toBe('https://private.test/rx.webp')
    expect(screen.getByText('Check it before you accept.')).toBeTruthy()
    expect(screen.getByText('للأطفال')).toBeTruthy()
    expect(screen.getAllByText('Needs a prescription')).toHaveLength(1)
    expect(screen.getByText('Augmentin').closest('li')?.textContent).toContain('Needs a prescription')
    cleanup()
    await openPage('/merchant/orders/rx-on')
    await screen.findByRole('button', { name: 'Enlarge Prescription' })
    expect(screen.queryByText('Check it before you accept.')).toBeNull()
    cleanup()
    await openPage('/merchant/orders/new')
    await screen.findByText('بسرعة')
    expect(screen.queryByText('Prescription')).toBeNull()
  })

  it('accepts with the time it takes, and goes on to the next one', async () => {
    const page = await openPage('/merchant/orders/new')
    await screen.findByText('بسرعة')
    await press('Accept')
    const sheet = within(await screen.findByRole('dialog', { name: 'How long to prepare it?' }))
    expect(sheet.getByRole('radio', { name: '20 minutes' }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(sheet.getByRole('radio', { name: '30 minutes' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Accept order' }))
    await screen.findByText('You accepted order #1042.')
    expect(db.writes()).toMatchObject([{ path: 'rpc/accept_order', body: { p_order_id: 'new', p_prep_minutes: 30 } }])
    await waitFor(() => expect(page.path()).toBe(isWide ? '/merchant/orders/newer' : '/merchant/orders'))
  })

  it('takes another time, within limits', async () => {
    await openPage('/merchant/orders/new')
    await screen.findByText('بسرعة')
    await press('Accept')
    const sheet = within(await screen.findByRole('dialog', { name: 'How long to prepare it?' }))
    await userEvent.click(sheet.getByRole('radio', { name: 'Another time' }))
    await userEvent.type(sheet.getByLabelText('Time in minutes'), '200')
    await userEvent.click(sheet.getByRole('button', { name: 'Accept order' }))
    await sheet.findByText('Enter a time from 5 to 180 minutes.')
    expect(db.writes()).toEqual([])
    await userEvent.clear(sheet.getByLabelText('Time in minutes'))
    await userEvent.type(sheet.getByLabelText('Time in minutes'), '٢٥')
    await userEvent.click(sheet.getByRole('button', { name: 'Accept order' }))
    await waitFor(() => expect(db.writes()[0]?.body).toEqual({ p_order_id: 'new', p_prep_minutes: 25 }))
  })

  it('rejects with a reason that the customer reads', async () => {
    await openPage('/merchant/orders/new')
    await screen.findByText('بسرعة')
    await press('Reject')
    const sheet = within(await screen.findByRole('dialog', { name: 'Why reject this order?' }))
    await userEvent.click(sheet.getByRole('radio', { name: 'Another reason' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Reject order' }))
    await sheet.findByText('Write a reason, 3 to 300 letters.')
    expect(db.writes()).toEqual([])
    await userEvent.click(sheet.getByRole('radio', { name: 'The store is closing' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Reject order' }))
    await screen.findByText('You rejected order #1042.')
    expect(db.writes()).toMatchObject([{ path: 'rpc/reject_order', body: { p_order_id: 'new', p_reason: 'The store is closing' } }])
  })

  it('shows what became of an order that somebody else changed', async () => {
    await openPage('/merchant/orders/new')
    await screen.findByText('بسرعة')
    await press('Accept')
    db.state.answer = () => {
      Object.assign(db.tables.orders[0]!, { status: 'cancelled' })
      return refuse('order_changed')
    }
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Accept order' }))
    await screen.findByText('This order has changed. Check its new status.')
    await screen.findByText('Cancelled')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull()
  })

  it('leads to the driver', async () => {
    await openPage('/merchant/orders/coming?tab=active')
    const link = await screen.findAllByRole('link', { name: 'Call the driver, محمود سيد' })
    expect(link.at(-1)?.getAttribute('href')).toBe('tel:+201000000002')
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull()
  })

  it('confirms once that the items are back', async () => {
    await openPage('/merchant/orders/back?tab=active')
    await screen.findByText('The customer wasn’t there')
    expect(screen.getByText('The customer didn’t receive the order. The driver brings the items back, and you repay EGP 252.')).toBeTruthy()
    await press('Items are back')
    const sheet = within(await screen.findByRole('dialog', { name: 'Did you get the items and repay the driver?' }))
    expect(sheet.getByText('Confirm after you repay EGP 252. You can’t undo it.')).toBeTruthy()
    await userEvent.click(sheet.getByRole('button', { name: 'Yes, they’re back' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(db.writes()).toMatchObject([{ path: 'rpc/confirm_return', body: { p_order_id: 'back' } }])
    await screen.findByText('Returned')
    expect(screen.queryByRole('button', { name: 'Items are back' })).toBeNull()
  })

  it('says why an order was rejected', async () => {
    await openPage('/merchant/orders/no?tab=done')
    await screen.findByText('الأصناف خلصت')
    expect(screen.queryByText('The driver pays you')).toBeNull()
  })

  it('says so if there is nothing', async () => {
    db.tables.orders.length = 0
    await openPage('/merchant/orders')
    await screen.findByText('No new orders')
  })

  it('says that an order does not exist', async () => {
    await openPage('/merchant/orders/nothing')
    await screen.findByText('This order doesn’t exist.')
  })
})
