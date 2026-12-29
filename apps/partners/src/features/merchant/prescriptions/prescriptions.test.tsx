// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { forgetMessages } from '@laffa/web-core/lib/use-chat'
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
  forgetMessages()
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
/** The chat has the photos, and a wide screen has them over the form as well. */
const ready = async () => (await screen.findAllByRole('button', { name: 'Enlarge Prescription 1' }))[0]!
const message = (n: string, author: 'customer' | 'pharmacy', body: string | null, minute: number, more: object = {}) => ({
  id: n, author, body, photo_path: null, created_at: `2026-12-24T10:${String(minute).padStart(2, '0')}:00Z`, ...more,
})
const seenText = (one: Element) => {
  const copy = one.cloneNode(true) as Element
  // The name is for those who do not see on which side it stands.
  copy.querySelectorAll('.sr-only').forEach((hidden) => hidden.remove())
  return copy.textContent
}
const lines = async () => {
  const log = await screen.findByRole('log', { name: 'Chat' })
  return within(log).getAllByRole('listitem').filter((one) => one.parentElement?.parentElement === log).map((one) => seenText(one)?.replaceAll('\u00A0', ' '))
}
const field = () => screen.findByRole('textbox', { name: 'Message the customer' })
const isOff = (button: HTMLElement) => button.matches(':disabled, [aria-disabled="true"]')

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })
  /** A phone has the form behind a button. */
  const write = async () => {
    await ready()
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
    await ready()
    expect((await screen.findAllByRole('button', { name: 'Enlarge Prescription 2' })).length).toBe(isWide ? 2 : 1)
    expect(screen.getByText('علبة واحدة')).toBeTruthy()
    expect(document.body.textContent).toContain('منى أحمد · El Hamra')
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
    // Words go into the chat.
    expect(screen.queryByLabelText('Note for the customer')).toBeNull()
    expect(screen.getByText('The driver pays you').closest('div[data-pay]')?.textContent).toMatch(/EGP\s281/)
    await press(/^Send quote, EGP\s281$/)
    await screen.findByText('The quote was sent.')
    expect(writes('quote_prescription')).toEqual([
      {
        p_id: id, p_prep_minutes: 30,
        p_items: [{ name: 'Augmentin 1g', pieces: 1, price_cents: 18_500 }, { name: 'Panadol', pieces: 2, price_cents: 4800 }, { name: 'Brufen', pieces: 1, price_cents: null }],
      },
    ])
    // The talk goes on in the same place, and the quote is a part of it.
    expect(page.path()).toBe(`/merchant/orders/${id}`)
    await screen.findByRole('region', { name: 'Price quote' })
    // What the pharmacist saw goes first, so that the quote answers it.
    expect(db.writes().map(({ path }) => path).filter((path) => path.startsWith('rpc/'))).toEqual(['rpc/read_prescription_messages', 'rpc/quote_prescription'])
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
    await ready()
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
    await screen.findByText('Don’t prepare anything until the customer accepts.')
    const card = within(await screen.findByRole('region', { name: 'Price quote' }))
    expect(card.getByText('Valid until 2:20 PM')).toBeTruthy()
    expect(card.getByText(/Brufen 400/).closest('s')).toBeTruthy()
    // Neither the delivery nor the total of the customer is theirs to know.
    expect(card.getAllByRole('definition').map((one) => one.textContent?.replaceAll('\u00A0', ' '))).toEqual(['EGP 281'])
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
    if (!isWide) await userEvent.click(screen.getByRole('tab', { name: 'Details' }))
    // A phone has the photos behind a row, and nothing is missing there.
    if (!isWide) await press('Prescription 2 photos')
    await press('Prescription 2')
    await screen.findAllByRole('button', { name: 'Enlarge Prescription 2' })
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
      prep_minutes: 25, accepted_at: '2026-12-24T10:24:00Z', prescription: { customer_note: 'علبة واحدة', images: mine().images, pharmacy_unread: 0 },
    }))
    Object.assign(mine(), { status: 'accepted', closed_at: '2026-12-24T10:24:00Z', order: { status: 'accepted', delivery_fee_cents: 1500, history: [] } })
    act(() => db.realtime.change())
    await heading('Order #1050', isWide ? 2 : 1)
    await waitFor(async () => expect((await lines()).at(-1)).toBe('The customer accepted the quote, 12:24 PM'))
    expect(within(screen.getByRole('region', { name: 'Price quote' })).getByText('Accepted')).toBeTruthy()
    expect(await field()).toBeTruthy()
  })

  it('talks to the customer, and marks what it saw', async () => {
    Object.assign(mine(), { pharmacy_unread: 1, messages: [message('a', 'customer', 'عندك Otrivin؟', 5)] })
    await openPage(`/merchant/orders/${id}`)
    await waitFor(() => expect(writes('read_prescription_messages')).toEqual([{ p_id: id, p_seen: '2026-12-24T10:05:00Z' }]))
    expect((await lines()).slice(1)).toEqual(['علبة واحدة12:00 PM', 'عندك Otrivin؟12:05 PM'])
    await userEvent.type(await field(), 'أيوه')
    await press('Send')
    await waitFor(async () => expect((await lines()).at(-1)).toBe('أيوه12:25 PM'))
    expect(writes('send_prescription_message')).toMatchObject([{ p_id: id, p_body: 'أيوه', p_seen: '2026-12-24T10:05:00Z' }])
    expect(screen.getAllByText('Waiting for you').length).toBeGreaterThan(0)
  })

  it('cannot send a phone number', async () => {
    await openPage(`/merchant/orders/${id}`)
    await userEvent.type(await field(), '0882331234')
    await press('Send')
    expect((await screen.findByRole('alert')).textContent).toContain('Laffa can see this attempt.')
    expect((await lines()).slice(1)).toEqual(['علبة واحدة12:00 PM'])
  })

  it('has to answer again when the customer wants something else after the quote', async () => {
    Object.assign(mine(), QUOTED, { waiting_since: '2026-12-24T10:22:00Z', closes_at: null, pharmacy_unread: 1, messages: [message('a', 'customer', 'شيل Panadol', 22)] })
    await openPage('/merchant/orders')
    await findRow('Prescription #1050')
    expect(row('Prescription #1050').textContent).toMatch(/Waiting for you.*شيل Panadol.*1 new message/)
    expect(screen.getByRole('radio', { name: 'New 1' })).toBeTruthy()
  })

  it('may take a quote back until the customer accepts', async () => {
    Object.assign(mine(), QUOTED)
    await openPage(`/merchant/orders/${id}?view=details`)
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }))
    const sheet = within(await screen.findByRole('dialog', { name: 'Why can’t you take it?' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Decline the request' }))
    await waitFor(() => expect(writes('reject_prescription')).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull())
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
    await ready()
    await fillItem(0, 'A', '1', '10')
    await slowly(() => press(/^Send quote/), () => userEvent.click(row('Order #1042')))
    await screen.findByText('The quote was sent.')
    expect(page.path()).toBe('/merchant/orders/other')
  })

  it('nor from another page', async () => {
    const page = await openPage(`/merchant/orders/${id}`)
    await ready()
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

it('says on a phone that something came while the quote is written, and does not call it seen', async () => {
  screenSize.isWide = false
  await openPage(`/merchant/orders/${id}`)
  await ready()
  await press('Write a quote')
  await fillItem(0, 'A', '1', '10')
  Object.assign(mine(), { pharmacy_unread: 1, messages: [message('a', 'customer', 'استنى', 24)] })
  await act(async () => db.realtime.change())
  await screen.findByRole('button', { name: 'The customer sent a new message' })
  await press(/^Send quote/)
  await screen.findByText('The quote was sent.')
  expect(writes('read_prescription_messages')[0]).toEqual({ p_id: id, p_seen: '2026-12-24T10:00:00Z' })
})

it('does not call a message seen that a long form hides on a small laptop', async () => {
  Object.assign(screenSize, { isWide: true, isSmall: true })
  try {
    await openPage(`/merchant/orders/${id}`)
    await ready()
    await press('Write a quote')
    await fillItem(0, 'A', '1', '10')
    Object.assign(mine(), { pharmacy_unread: 1, messages: [message('a', 'customer', 'استنى', 24)] })
    await act(async () => db.realtime.change())
    await screen.findByRole('button', { name: 'The customer sent a new message' })
    expect(writes('read_prescription_messages')).toEqual([])
    // There is no arrow on a laptop, and the way back to the chat loses nothing.
    await press('Back')
    expect((await lines()).at(-1)).toMatch(/^استنى/)
    await press('Write a quote')
    expect(item(0).getByLabelText<HTMLInputElement>('Item').value).toBe('A')
  } finally {
    screenSize.isSmall = false
  }
})
