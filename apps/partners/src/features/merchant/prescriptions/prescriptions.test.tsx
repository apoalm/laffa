// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, findRow, heading, openPage, press, refuse, resize, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createHold, createStore, order, prescription, QUOTED } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let db: ReturnType<typeof createStore>
/** Drafts live as long as the page does, so each test has its own prescription. */
let count = 0
let id: string
const mine = () => db.tables.prescription_requests[0]!
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T10:25:00Z') })
  db = createStore()
  Object.assign(db.store.section!, { allows_prescription: true })
  id = `rx${(count += 1)}`
  db.tables.prescription_requests.push(prescription(id, 1050))
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

const writes = (path: string) => db.writes().filter((call) => call.path === `rpc/${path}`).map(({ body }) => body)
const item = (n: number) => within(screen.getAllByRole('group', { name: /./ }).filter((group) => within(group).queryByLabelText('Item'))[n]!)
const type = async (field: HTMLElement, text: string) => {
  await userEvent.clear(field)
  await userEvent.type(field, text)
}
const fillItem = async (n: number, name: string, pieces: string, price: string) => {
  await type(item(n).getByLabelText('Item'), name)
  await type(item(n).getByLabelText('Quantity'), pieces)
  await type(item(n).getByLabelText('Price each'), price)
}
const isOff = (button: HTMLElement) => button.matches(':disabled, [aria-disabled="true"]')

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })
  /** A phone has the form behind a button. */
  const write = async () => {
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    if (!isWide) await press('Write a quote')
  }

  it('has prescriptions among the orders', async () => {
    db.tables.orders.push(order('o', 1042, 'pending', { created_at: '2026-12-24T10:24:00Z' }))
    db.tables.prescription_requests.push(
      prescription('waits', 1049, QUOTED), prescription('no', 1048, { ...QUOTED, status: 'declined' }), prescription('late', 1047, { ...QUOTED, status: 'expired' }),
      prescription('sorry', 1046, { status: 'rejected' }),
    )
    await openPage('/merchant/orders')
    await findRow('Prescription #1050')
    expect(row('Prescription #1050').textContent).toMatch(/Waiting for you.*منى أحمد · El Hamra/)
    expect(screen.getByRole('radio', { name: 'New 2' })).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'In progress 1' }))
    await findRow('Prescription #1049')
    expect(row('Prescription #1049').textContent).toMatch(/With customer.*EGP\s281/)
    await userEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    await findRow('Prescription #1048')
    expect(row('Prescription #1048').textContent).toContain('Customer said no')
    expect(row('Prescription #1047').textContent).toContain('Quote expired')
    expect(row('Prescription #1046').textContent).toContain('You declined')
  })

  it('shows every photo, and what the customer wrote', async () => {
    await openPage(`/merchant/orders/${id}`)
    await heading('Prescription #1050', isWide ? 2 : 1)
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    await press('Prescription 2')
    await screen.findByRole('button', { name: 'Enlarge Prescription 2' })
    expect(screen.getByText('علبة واحدة')).toBeTruthy()
    expect(screen.getAllByText('منى أحمد').at(-1)?.closest('dl')?.textContent).toContain('El Hamra')
    for (const { query } of db.reads('prescription_requests')) expect(query.select).not.toMatch(/customer_id|address_id/)
  })

  it('sends a quote', async () => {
    const page = await openPage(`/merchant/orders/${id}`)
    await write()
    await fillItem(0, 'Augmentin 1g', '1', '185')
    await press('Add an item')
    await fillItem(1, 'Panadol', '2', '48')
    await press('Add an item')
    await type(item(2).getByLabelText('Item'), 'Brufen')
    await userEvent.click(item(2).getByRole('switch'))
    expect(item(2).queryByLabelText('Price each')).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: /^30 / }))
    await userEvent.type(screen.getByLabelText('Note for the customer'), 'اسأل دكتورك')
    expect(screen.getByText('The driver pays you').closest('div[data-pay]')?.textContent).toMatch(/EGP\s281/)
    await press(/^Send quote, EGP\s281$/)
    await screen.findByText('The quote was sent.')
    expect(writes('quote_prescription')).toEqual([
      {
        p_id: id, p_prep_minutes: 30, p_note: 'اسأل دكتورك',
        p_items: [{ name: 'Augmentin 1g', pieces: 1, price_cents: 18_500 }, { name: 'Panadol', pieces: 2, price_cents: 4800 }, { name: 'Brufen', pieces: 1, price_cents: null }],
      },
    ])
    await waitFor(() => expect(page.path()).toBe('/merchant/orders'))
  }, 15_000)

  it('says what is missing before it sends anything', async () => {
    await openPage(`/merchant/orders/${id}`)
    await write()
    expect(isOff(screen.getByRole('button', { name: /^Send quote/ }))).toBe(true)
    await fillItem(0, ' ', '1', '10')
    await press(/^Send quote/)
    expect(item(0).getByLabelText('Item').getAttribute('aria-invalid')).toBe('true')
    await fillItem(0, 'A', '1', '1000.25')
    expect(screen.getByText(/The largest order in El Qusiya is EGP\s1,000, and this quote is EGP\s1,000\.25/)).toBeTruthy()
    expect(isOff(screen.getByRole('button', { name: /^Send quote/ }))).toBe(true)
    expect(writes('quote_prescription')).toEqual([])
  })

  it('keeps what was written while somebody looks at another order, and at another width', async () => {
    db.tables.orders.push(order('o', 1042, 'pending'))
    await openPage(`/merchant/orders/${id}`)
    await write()
    await fillItem(0, 'Augmentin', '3', '185')
    resize(!isWide)
    expect((await screen.findByLabelText<HTMLInputElement>('Item')).value).toBe('Augmentin')
    resize(isWide)
    cleanup()
    await openPage('/merchant/orders/o')
    await screen.findByRole('button', { name: 'Accept' })
    cleanup()
    await openPage(`/merchant/orders/${id}`)
    expect((await screen.findByLabelText<HTMLInputElement>('Quantity')).value).toBe('3')
  })

  it('turns one down with a reason', async () => {
    await openPage(`/merchant/orders/${id}`)
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    await press('Decline')
    const sheet = within(await screen.findByRole('dialog', { name: 'Why can’t you take it?' }))
    await userEvent.click(sheet.getByRole('radio', { name: 'The photo isn’t clear, please take it again' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Decline the request' }))
    await waitFor(() => expect(writes('reject_prescription')).toEqual([{ p_id: id, p_reason: 'The photo isn’t clear, please take it again' }]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('waits for the customer, and corrects the quote until they answer', async () => {
    Object.assign(mine(), QUOTED)
    await openPage(`/merchant/orders/${id}`)
    await screen.findByText('Sent at 12:20 PM, valid until 2:20 PM. Don’t prepare anything until the customer accepts.')
    expect(screen.getByText('Brufen 400').closest('s')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull()
    await press('Edit the quote')
    expect(item(1).getByLabelText<HTMLInputElement>('Price each').value).toBe('48')
    expect(screen.getByLabelText<HTMLInputElement>(/minutes|How many/i).value).toBe('25')
    await type(item(1).getByLabelText('Price each'), '50')
    await press(/^Send quote, EGP\s285$/)
    await screen.findByText('The quote was sent.')
    expect(writes('quote_prescription')).toMatchObject([{ p_quoted_at: QUOTED.quoted_at, p_prep_minutes: 25, p_items: [{}, { price_cents: 5000 }, { price_cents: null }] }])
    await screen.findByRole('button', { name: 'Edit the quote' })
  })

  it('has the number of the request over the form, and keeps the prescription at hand after the quote', async () => {
    const page = await openPage(`/merchant/orders/${id}`)
    await write()
    const title = await heading(isWide ? 'Prescription #1050' : 'Quote', isWide ? 2 : 1)
    expect(title.closest('header')?.textContent).toContain('Prescription #1050')
    cleanup()
    Object.assign(mine(), QUOTED)
    await openPage(page.path())
    await screen.findByRole('button', { name: 'Edit the quote' })
    expect(screen.getByText('Brufen 400').closest('s')?.textContent).toBe('Not available: Brufen 400')
    expect(screen.getByRole('heading', { name: /^Prescription( 2 photos)?$/, level: 3 })).toBeTruthy()
    // A phone has the photos behind a row, and nothing is missing there.
    if (isWide) expect(screen.queryByRole('button', { name: 'Prescription 2 photos' })).toBeNull()
    else {
      expect(screen.queryByRole('button', { name: 'Enlarge Prescription 1' })).toBeNull()
      const opener = screen.getByRole('button', { name: 'Prescription 2 photos' })
      expect(opener.getAttribute('aria-expanded')).toBe('false')
      await userEvent.click(opener)
      expect(opener.getAttribute('aria-expanded')).toBe('true')
    }
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    await press('Prescription 2')
    await screen.findByRole('button', { name: 'Enlarge Prescription 2' })
    // The photo they are at stays through another width.
    resize(!isWide)
    if (isWide) await press('Prescription 2 photos')
    await screen.findByRole('button', { name: 'Enlarge Prescription 2' })
  })

  it('shows what became of it if the customer was faster', async () => {
    db.state.answer = (path) => {
      if (path !== 'rpc/quote_prescription') return undefined
      mine().status = 'cancelled'
      return refuse('prescription_changed')
    }
    await openPage(`/merchant/orders/${id}`)
    await write()
    await fillItem(0, 'A', '1', '10')
    await press(/^Send quote/)
    await screen.findByText('This request has changed. Check where it is now.')
    await screen.findByText('Cancelled')
    expect(screen.queryByRole('button', { name: /^Send quote/ })).toBeNull()
  })

  it('goes on with the order once the customer accepts', async () => {
    Object.assign(mine(), QUOTED)
    await openPage(`/merchant/orders/${id}`)
    await screen.findByRole('button', { name: 'Edit the quote' })
    db.tables.orders.push(order(id, 1050, 'accepted', {
      prep_minutes: 25, accepted_at: '2026-12-24T10:24:00Z', prescription: { customer_note: 'علبة واحدة', images: mine().images },
    }))
    mine().status = 'accepted'
    act(() => db.realtime.change())
    await heading('Order #1050', isWide ? 2 : 1)
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    expect(screen.getByText('علبة واحدة')).toBeTruthy()
  })
})

it('rings on every page, and says what it is', async () => {
  screenSize.isWide = true
  await openPage('/merchant/items')
  const bar = within(await screen.findByRole('region', { name: 'Prescription' }))
  expect(bar.getByRole('status').textContent).toMatch(/Prescription #1050.*El Hamra/)
})

it('still has those that wait after the section stopped taking them', async () => {
  screenSize.isWide = true
  Object.assign(db.store.section!, { allows_prescription: false })
  await openPage('/merchant/orders')
  await findRow('Prescription #1050')
})

describe('an answer that takes long', () => {
  const slowly = async (action: () => Promise<void>, leave: () => Promise<unknown>) => {
    const line = createHold()
    db.state.hold = line.hold
    await action()
    await leave()
    line.release()
  }
  beforeEach(() => {
    screenSize.isWide = true
    db.tables.orders.push(order('oldest', 1040, 'pending', { created_at: '2026-12-24T09:00:00Z' }), order('other', 1042, 'pending'))
  })

  it('does not take the pharmacist away from the order they opened meanwhile', async () => {
    const page = await openPage(`/merchant/orders/${id}`)
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    await fillItem(0, 'A', '1', '10')
    await slowly(() => press(/^Send quote/), () => userEvent.click(row('Order #1042')))
    await screen.findByText('The quote was sent.')
    expect(page.path()).toBe('/merchant/orders/other')
  })

  it('nor from another page', async () => {
    const page = await openPage(`/merchant/orders/${id}`)
    await screen.findByRole('button', { name: 'Enlarge Prescription 1' })
    await press('Decline')
    await slowly(
      () => press('Decline the request'),
      () => act(() => page.go('/merchant/items')),
    )
    await waitFor(() => expect(mine().status).toBe('rejected'))
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(page.path()).toBe('/merchant/items')
  })
})

it('forgets a correction that was given up', async () => {
  screenSize.isWide = true
  Object.assign(mine(), QUOTED)
  await openPage(`/merchant/orders/${id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Edit the quote' }))
  await type(item(1).getByLabelText('Price each'), '999')
  await press('Back')
  cleanup()
  await openPage(`/merchant/orders/${id}`)
  await userEvent.click(await screen.findByRole('button', { name: 'Edit the quote' }))
  expect(item(1).getByLabelText<HTMLInputElement>('Price each').value).toBe('48')
})
