// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { fakeBrowser, resetBrowser } from '@laffa/web-core/push/fake-browser'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { chimes, lock, resetSound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, findRow, heading, openPage, press, refuse, resize, row, screenSize, stubBrowser } from '../dashboard/test-kit'
import { BROKEN, cancelledBy, createCraftsman, CUSTOMER, day, job, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let craftsman: ReturnType<typeof createCraftsman>
/** Something happens in the database, and realtime says so. */
const change = (work: () => void) =>
  act(async () => {
    work()
    craftsman.change()
  })

beforeAll(() => {
  stubBrowser()
  stubSound()
})
beforeEach(() => {
  screenSize.isWide = true
  resetSound()
  craftsman = createCraftsman()
  mocks.client.current = craftsman.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('craftsman'))
})
afterEach(() => {
  cleanup()
  resetBrowser()
  toast.dismiss()
  vi.useRealTimers()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const line = (element: Element) => plain(element)?.replace(/\s+/g, ' ').trim()
const page = () => plain(document.body) ?? ''
const open = (n: number) => openPage(`/craftsman/requests/${uuid(n)}`)
/** The heading of the request that is open. */
const title = (n: number) => screen.findByRole('heading', { name: new RegExp(`^Plumber request .*#${1000 + n}`) })
const button = (name: string) => screen.queryByRole('button', { name })
const dialog = (name: string) => screen.findByRole('dialog', { name })
const step = () => document.querySelector('[aria-current=step]')?.textContent
const fact = (name: string) => plain(screen.getByText(name, { selector: 'dt' }).nextElementSibling)
/** The name, the phone, the address and the photos of the customer. */
const CUSTOMER_TEXT = /منى|0000 0001|شارع المدارس|الصيدلية/
const expectNobody = () => {
  expect(page()).not.toMatch(CUSTOMER_TEXT)
  expect(screen.queryByRole('button', { name: /^Enlarge Photo/ })).toBeNull()
  expect(document.querySelector('a[href^="tel:+20"]')).toBeNull()
}

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows whom to visit, and what for', async () => {
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    expect(screen.getAllByText('Go and see', { selector: 'section *' })).toHaveLength(1)
    expect(page()).toContain('Tomorrow · Afternoon 12–5')
    expect(step()).toBe('1. Visit')
    expect(screen.getByText('منى أحمد')).toBeTruthy()
    expect(page()).toContain('El Hamra, شارع المدارس, Floor 3')
    expect(page()).toContain('Landmark: قدام الصيدلية')
    expect(screen.getByRole('link', { name: 'Call the customer, منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(screen.getByRole('link', { name: 'Open the map' }).getAttribute('href')).toContain('query=27.44,30.81')
    expect(screen.getByText('حنفية المطبخ بتنقط')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^Enlarge Photo/ })).toHaveLength(1)
    expect(button('Write the price')).toBeTruthy()
    expect(button('I’m finished')).toBeNull()
  })

  it('sends a price with what it is for', async () => {
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await press('Write the price')
    const sheet = await dialog('What’s the price?')
    const send = () => userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    const price = within(sheet).getByRole('textbox', { name: 'How much for the whole job?' })
    const work = within(sheet).getByRole('textbox', { name: 'What will you do, and who pays for parts?' })
    await send()
    expect(price.getAttribute('aria-invalid')).toBe('true')
    expect(work.getAttribute('aria-invalid')).toBe('true')
    expect(within(sheet).getByText('Say what you’ll do, in 3 to 500 characters.')).toBeTruthy()
    for (const wrong of ['0', '60000']) {
      await userEvent.clear(price)
      await userEvent.type(price, wrong)
      await send()
      expect(price.getAttribute('aria-invalid')).toBe('true')
    }
    expect(craftsman.writes()).toEqual([])
    await userEvent.clear(price)
    await userEvent.type(price, '350')
    await userEvent.type(work, 'تغيير الخلاط، والخامات عليا')
    expect(plain(within(sheet).getByRole('button', { name: /^Send/ }))).toBe('Send EGP 350')
    // What is typed stays when a tablet is turned.
    await resize(!isWide)
    expect((await screen.findByRole<HTMLInputElement>('textbox', { name: 'How much for the whole job?' })).value).toBe('350')
    await userEvent.click(screen.getByRole('button', { name: /^Send EGP/ }))
    await screen.findByText('The customer has the price.')
    expect(craftsman.writes()).toEqual([{ path: 'rpc/quote_service', body: { p_id: uuid(1), p_cents: 35_000, p_note: 'تغيير الخلاط، والخامات عليا' } }])
    await waitFor(() => expect(step()).toBe('2. Price'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks before a notification leads away from a price that is being written', async () => {
    const browser = fakeBrowser()
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await press('Write the price')
    const sheet = await dialog('What’s the price?')
    const work = within(sheet).getByRole<HTMLTextAreaElement>('textbox', { name: 'What will you do, and who pays for parts?' })
    await userEvent.type(work, 'تغيير الخلاط')
    act(() => void browser.say({ type: 'laffa-open', path: '/craftsman/requests?tab=available' }))
    await dialog('Leave without saving?')
    await press('Keep editing')
    expect(work.value).toBe('تغيير الخلاط')
    expect(work.isConnected).toBe(true)
  })

  it('waits for the customer, and can still change the price', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    expect(step()).toBe('2. Price')
    // The sound is off, so nobody may count on it.
    expect(page()).toContain('Don’t start before they agree on their phone. Their answer shows up here.')
    expect(page()).not.toContain('hear a sound when they answer')
    await press('Turn on the sound')
    await waitFor(() => expect(page()).toContain('Don’t start before they agree on their phone. You’ll hear a sound when they answer.'))
    expect(page()).toContain('The price you wroteEGP 350تغيير الخلاط')
    expect(button('I can’t go')).toBeNull()
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    const price = within(sheet).getByRole<HTMLInputElement>('textbox', { name: 'How much for the whole job?' })
    expect(price.value).toBe('350')
    await userEvent.clear(price)
    await userEvent.type(price, '300')
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await screen.findByText('The customer has the price.')
    // Exactly the price that was on the screen, to the last digit.
    expect(craftsman.writes()[0]?.body).toMatchObject({ p_cents: 30_000, p_quoted_at: '2026-12-30T10:00:00.123456+00:00' })
  })

  it('does not change a price that the customer has answered', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    craftsman.db.answer = () => {
      Object.assign(craftsman.db.jobs[0]!, { status: 'approved' })
      return refuse('request_changed')
    }
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await screen.findByText('This request has changed. Check where it is now.')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(step()).toBe('3. Work')
  })

  it('knows that the price arrived when only the answer got lost', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    const price = within(sheet).getByRole('textbox', { name: 'How much for the whole job?' })
    await userEvent.clear(price)
    await userEvent.type(price, '300')
    craftsman.db.answer = () => {
      Object.assign(craftsman.db.jobs[0]!, { quote_cents: 30_000, quoted_at: '2026-12-30T11:00:00.5+00:00' })
      return { status: 500, body: {} }
    }
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await screen.findByText('The customer has the price.', undefined, { timeout: 3000 })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not write over a price that another device sent', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    await change(() => Object.assign(craftsman.db.jobs[0]!, { quote_cents: 50_000, quoted_at: '2026-12-30T11:00:00.5+00:00' }))
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await screen.findByText('The price has changed. Check it again.')
    expect(craftsman.writes()[0]?.body).toMatchObject({ p_quoted_at: '2026-12-30T10:00:00.123456+00:00' })
    await waitFor(() => expect(page()).toContain('EGP 500'))
  })

  it('keeps the price that was typed when the connection is lost', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    craftsman.db.answer = () => ({ status: 500, body: {} })
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await within(sheet).findByRole('alert', undefined, { timeout: 3000 })
    expect(within(sheet).getByRole<HTMLInputElement>('textbox', { name: 'How much for the whole job?' }).value).toBe('350')
  })

  it('plays when the customer agrees, and then finishes the job', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await change(() => void (craftsman.db.jobs[0]!.status = 'approved'))
    await waitFor(() => expect(step()).toBe('3. Work'))
    expect(chimes()).toBe(1)
    expect(plain(document.querySelector('[data-pay]'))).toBe('Collect from the customerIn cash when you finishEGP 350')
    expect(button('Change price')).toBeNull()
    await press('I’m finished')
    const sheet = await dialog('Is the job finished?')
    expect(plain(sheet)).toContain('The customer is told to pay you EGP 350 in cash. Their phone and address go away.')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Yes, finished' }))
    await waitFor(() => expect(plain(document.querySelector('[data-pay]'))).toBe('Collect from the customerIn cash. Laffa takes nothing from itEGP 350'))
    expect(craftsman.writes()).toEqual([{ path: 'rpc/complete_service', body: { p_id: uuid(1) } }])
    expectNobody()
    expect(chimes()).toBe(1)
  })

  it.each([
    ['completed', {}, 'Collect from the customer', 'EGP 350'],
    ['rejected_after_quote', {}, 'The customer declined the price', 'EGP 350'],
    ['cancelled', cancelledBy(CUSTOMER), 'The customer cancelled', undefined],
    ['cancelled', cancelledBy('admin'), 'Laffa cancelled the request', undefined],
  ])('shows nothing of the customer after %s %o', async (status, more, text, price) => {
    craftsman.db.jobs.push(job(1, status, more))
    await open(1)
    await title(1)
    expect(page()).toContain(text)
    expect(page()).toContain('The customer’s name, phone and address go away when a request ends.')
    expect(fact('Area')).toBe('El Hamra')
    expect(fact('When')).toBe('Tomorrow · Afternoon 12–5')
    if (price) expect(page()).toContain(price)
    expect(step()).toBeUndefined()
    expectNobody()
    for (const name of ['Write the price', 'Change price', 'I’m finished', 'I can’t go']) expect(button(name)).toBeNull()
  })

  it.each([
    ['the customer', cancelledBy(CUSTOMER), 'The customer cancelled'],
    ['Laffa', cancelledBy('admin'), 'Laffa cancelled the request'],
  ])('closes the form of the price when %s cancels, and hides the customer', async (_who, more, text) => {
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await press('Turn on the sound')
    await press('Write the price')
    await dialog('What’s the price?')
    await change(() => void (craftsman.db.jobs = [job(1, 'cancelled', more)]))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findAllByText(text)).length).toBeGreaterThan(0)
    expectNobody()
    await waitFor(() => expect(chimes()).toBe(1))
  })

  it('hides a request that an admin gave to somebody else, within fifteen seconds', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true })
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Write the price' }))
    await dialog('What’s the price?')
    // Realtime does not tell about a row that is not theirs any more.
    craftsman.db.jobs = []
    await act(async () => void (await vi.advanceTimersByTimeAsync(16_000)))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await screen.findAllByText('This request isn’t with you any more.')).length).toBeGreaterThan(0)
    expectNobody()
  })

  it('does not show the customer again when a read fails after that', async () => {
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await change(() => void (craftsman.db.jobs = []))
    await waitFor(() => expectNobody())
    // Without a connection the page knows nothing new, and must not go back to what it read before.
    craftsman.db.answerRead = (path) => (path === 'service_requests' ? BROKEN : undefined)
    await change(() => {})
    await screen.findByText('Not connected.')
    expectNobody()
    expect(button('Write the price')).toBeNull()
  })

  it('says why a price did not arrive, also if the form has nothing to change by then', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await open(1)
    await title(1)
    await press('Change price')
    const sheet = await dialog('What’s the price?')
    craftsman.db.slow = 'service_request_offers'
    craftsman.db.answer = () => {
      Object.assign(craftsman.db.jobs[0]!, { status: 'approved' })
      return refuse('request_changed')
    }
    await userEvent.click(within(sheet).getByRole('button', { name: /^Send/ }))
    await screen.findByText('This request has changed. Check where it is now.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(step()).toBe('3. Work')
  })

  it('says how to give a request back, only before there is a price', async () => {
    craftsman.db.jobs.push(job(1, 'accepted'))
    await open(1)
    await title(1)
    await press('I can’t go')
    const sheet = await dialog('Can’t go?')
    expect(sheet.textContent).toContain('Only before you write a price.')
    expect(within(sheet).getByRole('link').getAttribute('href')).toBe('tel:19000')
  })

  it('says on which day a job that was for now was over', async () => {
    craftsman.db.jobs.push(job(1, 'completed', { timing: 'now', scheduled_on: null, scheduled_period: null, closed_at: '2026-12-04T10:00:00Z' }))
    await open(1)
    await title(1)
    const main = screen.getByRole('main').textContent
    expect(main).toContain('4 Dec')
    expect(main).not.toMatch(/Now/)
  })

  it('reports a customer once, and shows the answer', async () => {
    craftsman.db.jobs.push(job(1, 'completed'))
    await open(1)
    await title(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Problem with the customer?' }))
    const sheet = await dialog('Problem with the customer?')
    const send = () => userEvent.click(within(sheet).getByRole('button', { name: 'Send to Laffa' }))
    await send()
    expect(within(sheet).getAllByRole('alert').length).toBeGreaterThan(0)
    expect(craftsman.writes()).toEqual([])
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Didn’t pay' }))
    await userEvent.type(within(sheet).getByRole('textbox'), 'دفع 200 بس')
    await send()
    await screen.findByText('We got it. We’ll answer you here.')
    expect(craftsman.writes()).toEqual([
      { path: 'rpc/open_service_complaint', body: { p_id: uuid(1), p_kind: 'not_paid', p_description: 'دفع 200 بس', p_photos: [] } },
    ])
    const report = (await screen.findByRole('heading', { name: 'Didn’t pay' })).parentElement!.parentElement!
    expect(report.textContent).toContain('In review')
    expect(button('Problem with the customer?')).toBeNull()
    await change(() => Object.assign((craftsman.db.jobs[0]!.complaints as object[])[0]!, { status: 'resolved', resolution: 'هيدفع بكرة' }))
    await waitFor(() => expect(page()).toContain('Laffa’s answerهيدفع بكرة'))
    // They may report again, and nothing opens by itself.
    await screen.findByRole('button', { name: 'Problem with the customer?' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('says when it is too late to report', async () => {
    craftsman.db.jobs.push(job(1, 'completed'))
    await open(1)
    await title(1)
    await userEvent.click(await screen.findByRole('button', { name: 'Problem with the customer?' }))
    const sheet = await dialog('Problem with the customer?')
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Didn’t pay' }))
    await userEvent.type(within(sheet).getByRole('textbox'), 'دفع 200 بس')
    craftsman.db.slow = 'service_request_offers'
    craftsman.db.answer = () => {
      craftsman.db.canReport = false
      return refuse('complaint_closed')
    }
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send to Laffa' }))
    await screen.findByText('The time to report this is over. Contact support.')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('still hears the answer to a price after they stop, and lets the screen sleep then', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await openPage('/craftsman/requests')
    await screen.findByRole('switch')
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await userEvent.click(screen.getByRole('switch'))
    await screen.findByText('You’re not available')
    expect(lock.isHeld).toBe(true)
    await change(() => void (craftsman.db.jobs[0]!.status = 'approved'))
    await waitFor(() => expect(chimes()).toBe(1))
    await waitFor(() => expect(lock.isHeld).toBe(false))
    // Without a price that waits, there is nothing to hear.
    expect(button('Turn on the sound')).toBeNull()
  })

  it('offers the sound to somebody who takes nothing new but waits for an answer', async () => {
    craftsman.db.subscription.status = 'expired'
    craftsman.db.jobs.push(job(1, 'quoted'))
    await openPage('/craftsman/requests')
    await screen.findByRole('button', { name: 'Turn on the sound' })
    await change(() => void (craftsman.db.jobs[0]!.status = 'accepted'))
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
  })

  it('says once on another page that the customer declined', async () => {
    craftsman.db.jobs.push(job(1, 'quoted'))
    await openPage('/craftsman/wallet')
    await screen.findByRole('button', { name: 'Turn on the sound' })
    await press('Turn on the sound')
    await waitFor(() => expect(button('Turn on the sound')).toBeNull())
    await change(() => void (craftsman.db.jobs = [job(1, 'rejected_after_quote')]))
    await screen.findByText('The customer declined the price')
    await change(() => {})
    expect(screen.getAllByText('The customer declined the price')).toHaveLength(1)
    expect(chimes()).toBe(1)
  })

  it('has no report while the request runs, or once the time for it is over', async () => {
    craftsman.db.canReport = false
    craftsman.db.jobs.push(job(1, 'accepted'), job(2, 'completed'))
    const opened = await open(1)
    await title(1)
    expect(button('Problem with the customer?')).toBeNull()
    await act(async () => void (await opened.go(`/craftsman/requests/${uuid(2)}`)))
    await title(2)
    expect(button('Problem with the customer?')).toBeNull()
  })

  it('lists what is with them, and what is over', async () => {
    craftsman.db.jobs.push(
      job(1, 'accepted'), job(2, 'quoted', { trade_name_en: 'AC repair', scheduled_on: day(0), scheduled_period: 'evening' }), job(3, 'completed'), job(4, 'rejected_after_quote'),
      job(5, 'cancelled', cancelledBy(CUSTOMER)), job(6, 'cancelled', cancelledBy('admin')),
    )
    const opened = await openPage('/craftsman/requests?tab=mine')
    expect(line(await findRow('Plumber request .*#1001'))).toBe('Plumber request #1001 Go and see El Hamra · Tomorrow · Afternoon 12–5')
    expect(line(row('AC repair request .*#1002'))).toBe('AC repair request #1002 Waiting for the customer El Hamra · Today · Evening 5–10 Price EGP 350')
    expect(screen.queryByRole('link', { name: /#1003/ })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    expect(line(await findRow('Plumber request .*#1003'))).toMatch(/^Plumber request #1003 Done El Hamra · .*24 Dec.* Collected EGP 350$/)
    expect(line(row('Plumber request .*#1004'))).toMatch(/Declined El Hamra · .*24 Dec/)
    expect(line(row('Plumber request .*#1005'))).toContain('Customer cancelled')
    expect(line(row('Plumber request .*#1006'))).toContain('Laffa cancelled')
    expect(opened.href()).toBe('/craftsman/requests?tab=done')
    await userEvent.click(row('Plumber request .*#1003'))
    await waitFor(() => expect(opened.path()).toBe(`/craftsman/requests/${uuid(3)}`))
  })

  it('says that there is nothing', async () => {
    await openPage('/craftsman/requests?tab=mine')
    await heading('You have no requests')
    await userEvent.click(screen.getByRole('radio', { name: 'Finished' }))
    await heading('No finished requests yet')
  })
})
