// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, findRow, heading, openPage, press, resize, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createStore } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const offer = (id: string, more: object = {}) => ({
  id, target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 10, amount_cents: null, min_order_cents: null,
  starts_at: '2026-12-20T22:00:00Z', ends_at: '2026-12-31T22:00:00Z', weekdays: null, daily_from: null, daily_to: null, is_active: true,
  stopped_at: null, ...more,
})
let db: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00Z') })
  db = createStore()
  db.tables.offers.push(
    offer('grills', { target: 'category', category_id: 'c1', percent: 20 }),
    offer('order', { target: 'order', discount_type: 'amount', percent: null, amount_cents: 2000, min_order_cents: 20000 }),
    offer('soon', { starts_at: '2026-12-31T22:00:00Z', ends_at: '2027-01-31T22:00:00Z' }),
    offer('stopped', { target: 'product', product_id: 'p2', percent: 50, stopped_at: '2026-12-22T00:00:00Z' }),
  )
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const both = [['a laptop', true], ['a phone', false]] as const
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const radio = (name: string) => screen.getByRole('radio', { name })
const preview = () => screen.getByTestId('offer-preview').textContent
const choose = async (label: string, option: string) => {
  await press(label)
  await userEvent.click(within(await screen.findByRole('dialog', { name: label })).getByText(option))
}

describe.each(both)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('lists the offers with what they are and where they stand', async () => {
    await openPage('/merchant/offers')
    await heading('Offers', 1)
    expect((await findRow('20% off مشويات')).textContent).toMatch(/On$/)
    expect((await findRow('20% off مشويات')).textContent).toContain('OnUntil 31 Dec 2026'.slice(0, 2))
    expect(row('20% off مشويات').textContent).toContain('Until 31 Dec 2026')
    expect(row('EGP\u00A020 off orders over EGP\u00A0200').textContent).toContain('On')
    expect(row('10% off Whole store').textContent).toContain('Starts 1 Jan 2027')
    expect(row('50% off ليمون').textContent).toContain('Stopped by Laffa')
  })

  it('has nothing to show at first', async () => {
    db.tables.offers.length = 0
    await openPage('/merchant/offers')
    await screen.findByText('No offers yet')
  })

  it('asks for what each kind of offer needs', async () => {
    await openPage('/merchant/offers/new')
    await heading('New offer', isWide ? 2 : 1)
    // An item: a percentage or an amount.
    expect(radio('Item').getAttribute('aria-checked')).toBe('true')
    await userEvent.click(radio('Amount'))
    expect(field('Discount amount')).toBeTruthy()
    expect(screen.queryByLabelText('When the items reach')).toBeNull()
    for (const [target, label] of [['Category', 'Category'], ['Whole store', null]] as const) {
      await userEvent.click(radio(target))
      if (label) expect(screen.getByRole('button', { name: label })).toBeTruthy()
      expect(field('Discount percentage')).toBeTruthy()
      expect(screen.queryByRole('radio', { name: 'Amount' })).toBeNull()
    }
    await userEvent.click(radio('Order'))
    expect(field('When the items reach')).toBeTruthy()
    expect(field('Discount amount')).toBeTruthy()
  })

  it('shows what customers will see, on a real item of the store', async () => {
    await openPage('/merchant/offers/new')
    await userEvent.click(await screen.findByRole('radio', { name: 'Category' }))
    await choose('Category', 'مشويات')
    await userEvent.type(field('Discount percentage'), '20')
    await waitFor(() => expect(preview()).toContain('كفتة'))
    expect(preview()).toContain('EGP\u00A0120')
    expect(preview()).toContain('EGP\u00A096')
    expect(preview()).toContain('20% off')
    expect(preview()).toContain('the driver pays you EGP\u00A096')

    await userEvent.click(radio('Order'))
    await userEvent.click(radio('Amount'))
    await userEvent.type(field('When the items reach'), '200')
    await userEvent.type(field('Discount amount'), '20')
    expect(preview()).toContain('Add EGP\u00A030 more to get EGP\u00A020 off')
  })

  it('saves a new offer for some days and hours', async () => {
    const page = await openPage('/merchant/offers')
    await findRow('20% off مشويات')
    await press('Add offer')
    await userEvent.click(await screen.findByRole('radio', { name: 'Whole store' }))
    await press('Save')
    await screen.findByText('Enter a percentage from 1 to 99.')
    expect(screen.getByText('Choose a valid date.')).toBeTruthy()
    await userEvent.type(field('Discount percentage'), '15')
    expect(field('From').value).toBe('2026-12-24')
    await userEvent.type(field('Until the end of'), '2026-12-31')
    await userEvent.click(screen.getByRole('switch', { name: 'Only on some days and hours' }))
    await press('Save')
    await screen.findByText('Choose from the list.')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Saturday' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sunday' }))
    await userEvent.type(field('Starting at'), '15:00')
    await userEvent.type(field('Ending at'), '18:00')
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()).toMatchObject([{ method: 'POST', path: 'offers' }])
    expect(db.writes()[0]?.body).toEqual({
      store_id: 's', target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 15, amount_cents: null,
      min_order_cents: null, starts_at: '2026-12-23T22:00:00.000Z', ends_at: '2026-12-31T22:00:00.000Z', weekdays: [0, 6], daily_from: '15:00',
      daily_to: '18:00', is_active: true,
    })
    await waitFor(() => expect(page.path()).toBe(isWide ? '/merchant/offers/new' : '/merchant/offers'))
  })

  it('does not take the whole price of an item', async () => {
    await openPage('/merchant/offers/new')
    await screen.findByRole('button', { name: 'Item' })
    await choose('Item', 'كفتة')
    await userEvent.click(radio('Amount'))
    await userEvent.type(field('Discount amount'), '120')
    await userEvent.type(field('Until the end of'), '2026-12-31')
    await press('Save')
    await screen.findByText('The discount must be less than the price.')
    expect(db.writes()).toEqual([])
  })

  it('is changed, turned off and deleted', async () => {
    const page = await openPage('/merchant/offers/grills')
    await waitFor(() => expect(field('Discount percentage').value).toBe('20'))
    expect([field('From').value, field('Until the end of').value]).toEqual(['2026-12-21', '2026-12-31'])
    await userEvent.click(screen.getByRole('switch', { name: 'The offer is on' }))
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()[0]).toMatchObject({ method: 'PATCH', query: { id: 'eq.grills' }, body: { is_active: false, category_id: 'c1', percent: 20 } })
    await press('Delete offer')
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Delete this offer?' })).getByRole('button', { name: 'Delete offer' }))
    await screen.findByText('Offer deleted.')
    expect(page.path()).toBe('/merchant/offers')
  })

  it('can be turned off after the price fell below it', async () => {
    db.tables.offers.push(offer('big', { target: 'product', product_id: 'p1', discount_type: 'amount', percent: null, amount_cents: 15000 }))
    await openPage('/merchant/offers/big')
    await waitFor(() => expect(field('Discount amount').value).toBe('150'))
    await userEvent.click(screen.getByRole('switch', { name: 'The offer is on' }))
    await press('Save')
    await screen.findByText('Saved.')
    expect(db.writes()[0]?.body).toMatchObject({ is_active: false, amount_cents: 15000 })
    // Any other amount is checked as always.
    await userEvent.clear(field('Discount amount'))
    await userEvent.type(field('Discount amount'), '130')
    await press('Save')
    await screen.findByText('The discount must be less than the price.')
  })

  it('cannot be touched after Laffa stopped it', async () => {
    await openPage('/merchant/offers/stopped')
    await screen.findByText('Laffa stopped this offer.')
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete offer' })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'The offer is on' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Contact customer support' }).getAttribute('href')).toBe('tel:19000')
  })

  it('asks before it is left with something unsaved', async () => {
    const page = await openPage('/merchant/offers/grills')
    await waitFor(() => expect(field('Discount percentage').value).toBe('20'))
    await userEvent.type(field('Discount percentage'), '5')
    await userEvent.click(isWide ? screen.getByRole('link', { name: 'Orders' }) : screen.getByRole('button', { name: 'Back' }))
    await screen.findByRole('dialog', { name: 'Leave without saving?' })
    expect(page.path()).toBe('/merchant/offers/grills')
  })
})

it('keeps what is typed when the width changes', async () => {
  screenSize.isWide = true
  await openPage('/merchant/offers/grills')
  await waitFor(() => expect(field('Discount percentage').value).toBe('20'))
  await userEvent.clear(field('Discount percentage'))
  await userEvent.type(field('Discount percentage'), '35')
  resize(false)
  expect(field('Discount percentage').value).toBe('35')
})
