// @vitest-environment jsdom
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import { toast } from '@laffa/ui/components/toaster'
import { fakeBrowser, KEY, resetBrowser as resetPush } from '@laffa/web-core/push/fake-browser'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapOf, choosePlace, customer, deviceOf, heading, live, network, NOW, openPage, press, refuse, resetBrowser, stubBrowser, written } from '../../test-kit'
import { at, history, ID, service, type ServiceRow, servicesOf } from './test-kit'

// From the search for a craftsman to the end of the job. request.test.tsx has what comes before.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let rows: ServiceRow[]
const open = () => openPage(`/orders/${ID}`)
/** Something else happened, and realtime says so. */
const change = async (...next: ServiceRow[]) => {
  rows = next
  await act(async () => live.channels[0]!.change())
}
const plain = (text: string | null | undefined) => text?.replaceAll('\u00a0', ' ').replace(/[\u2066-\u2069]/g, '')
const page = () => plain(document.querySelector('main')!.textContent)
const steps = () => within(screen.getByRole('list', { name: /^Plumber request/ })).getAllByRole('listitem').map((step) => plain(step.textContent))
const current = () => plain(document.querySelector('li[aria-current=step]')?.textContent)
const dialog = async () => within(await screen.findByRole('dialog'))
const sent = (name: string) => written(`rpc/${name}`).map(({ body }) => body)
const byName = (name: string) => screen.queryByRole('button', { name })

beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setInterval', 'clearInterval'] })
  rows = []
  resetBrowser({
    orders: { body: [] }, prescription_requests: { body: [] }, service_requests: servicesOf(() => rows),
    '/functions/v1/signed-media-url': { body: { url: 'https://private.test/tap.webp' } },
  })
  choosePlace(7, 3)
  mocks.client.current = deviceOf('user-1')
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(customer))
})
afterEach(() => {
  act(() => void toast.dismiss())
  cleanup()
  vi.useRealTimers()
})

describe('the search', () => {
  it('offers to tell them, until a craftsman has accepted', async () => {
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY)
    fakeBrowser()
    rows = [service('pending')]
    await open()
    await screen.findByRole('group', { name: 'Want to know when somebody accepts?' })
    expect(screen.getByText('Get a notification when a craftsman accepts, and when they send a price.')).toBeTruthy()
    await change(service('accepted'))
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Want to know when somebody accepts?' })).toBeNull())
    resetPush()
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', '')
  })

  it('says what was asked for, and that it goes on', async () => {
    rows = [service('pending')]
    await open()
    await heading('Finding a craftsman', 2)
    expect(plain((await heading(/request/, 1)).textContent)).toBe('Plumber request #1042')
    expect(screen.getAllByText('Tomorrow · Afternoon 12–5').length).toBeGreaterThan(0)
    expect(screen.getByText('Updates live')).toBeTruthy()
    expect(steps()).toEqual(['Finding a craftsman', 'Craftsman accepted', 'Price quote', 'Work in progress', 'Done'])
    expect(current()).toBe('Finding a craftsman')
    for (const part of ['حنفية المطبخ بتنقط', 'El Hamra', 'شارع المدارس']) expect(page()).toContain(part)
    expect(await screen.findByRole('button', { name: 'Enlarge Photos of the problem 1' })).toBeTruthy()
  })

  it('says so when it takes long, also while the page is open', async () => {
    rows = [service('pending')]
    await open()
    await heading('Finding a craftsman', 2)
    await act(() => vi.advanceTimersByTimeAsync(6 * 60_000))
    await heading('Still looking... this may take a while', 2)
    expect(current()).toBe('Finding a craftsman16 minutes ago')
  })

  it('says why it began again for as long as it goes on', async () => {
    rows = [service('pending', { created_at: at('10:00'), history: history(['pending', '10:00'], ['accepted', '10:05'], ['pending', '14:30']) })]
    await open()
    await heading('Finding another craftsman', 2)
    expect(current()).toBe('Finding a craftsman30 minutes ago')
  })

  it('tells a screen reader what changes, on a line that stays', async () => {
    rows = [service('pending')]
    await open()
    await heading('Finding a craftsman', 2)
    const line = document.querySelector('main [role=status]')!
    expect(line.textContent).toBe('Finding a craftsman')
    await change(service('accepted'))
    await waitFor(() => expect(plain(line.textContent)).toBe('Craftsman accepted: محمد عبد الرحيم'))
    await change(service('quoted'))
    await waitFor(() => expect(plain(line.textContent)).toBe('Price quote: EGP 350'))
    expect(line.isConnected).toBe(true)
  })

  it('does not offer to tell them about an answer that can no longer come', async () => {
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', KEY)
    fakeBrowser()
    rows = [service('pending', { scheduled_on: '2026-12-24', scheduled_period: 'morning', created_at: at('08:00'), history: history(['pending', '08:00']) })]
    await open()
    await heading('The time has passed', 2)
    await act(async () => {})
    expect(screen.queryByRole('group', { name: 'Want to know when somebody accepts?' })).toBeNull()
    resetPush()
    vi.stubEnv('VITE_PUSH_PUBLIC_KEY', '')
  })

  it('ends with the hours that were chosen, as nobody is offered it after them', async () => {
    rows = [service('pending', { scheduled_on: '2026-12-24', scheduled_period: 'morning', created_at: at('08:00'), history: history(['pending', '08:00'], ['accepted', '08:05'], ['pending', '08:30']) })]
    await open()
    await heading('The time has passed', 2)
    expect(page()).toContain('Nobody accepted in that time. Ask again for a new time, and cancel this one.')
    expect(page()).not.toMatch(/looking|Finding/i)
    expect(document.querySelector('main [role=status]')!.textContent).toBe('The time has passed')
    expect(screen.getByRole('link', { name: 'Request another craftsman' }).getAttribute('href')).toBe('/services?trade=1')
    await press('Cancel request')
    expect((await dialog()).getByRole('button', { name: 'Cancel request' })).toBeTruthy()
  })

  it('ends while the page is open', async () => {
    // The afternoon ends at five.
    vi.setSystemTime(Date.parse(at('16:59')))
    rows = [service('pending', { scheduled_on: '2026-12-24', created_at: at('16:50'), history: history(['pending', '16:50']) })]
    await open()
    await heading('Finding a craftsman', 2)
    await act(() => vi.advanceTimersByTimeAsync(2 * 60_000))
    await heading('The time has passed', 2)
  })

  it('has ended in the list as well', async () => {
    rows = [service('pending', { scheduled_on: '2026-12-24', scheduled_period: 'morning' })]
    await openPage('/orders')
    expect(await screen.findByText('The time has passed')).toBeTruthy()
    expect(page()).not.toContain('Finding')
  })

  it('begins again when the craftsman cannot come', async () => {
    rows = [service('pending', { created_at: at('10:00'), history: history(['pending', '10:00'], ['accepted', '10:05'], ['pending', '14:55']) })]
    await open()
    await heading('Finding another craftsman', 2)
    expect(page()).toContain('Your request stands')
    expect(page()).not.toContain('محمد')
  })
})

describe('the craftsman', () => {
  it('is somebody to call, with what others said', async () => {
    rows = [service('accepted')]
    await open()
    await heading('محمد عبد الرحيم', 2)
    expect(page()).toContain('4.9')
    expect(page()).toContain('86 reviews')
    expect(page()).toContain('128 jobs')
    expect(screen.getByRole('link', { name: 'Call the craftsman' }).getAttribute('href')).toBe('tel:+201000000007')
    expect(screen.getByRole('heading', { name: 'Coming tomorrow in the afternoon, 12–5' })).toBeTruthy()
    expect(screen.getByText('They’ll call you before they come.')).toBeTruthy()
    expect(steps()[1]).toBe('Craftsman acceptedمحمد عبد الرحيم · 2:52 PM')
  })

  it('may be new, or come at once', async () => {
    rows = [service('accepted', { timing: 'now', scheduled_on: null, scheduled_period: null, craftsman: { photo_path: null, rating_avg: null, rating_count: 0, completed_jobs: 0 } })]
    await open()
    await heading('Coming now', 2)
    expect(screen.getByText('New on Laffa')).toBeTruthy()
    expect(page()).not.toMatch(/reviews|jobs/)
  })

  it('appears while the page is open', async () => {
    rows = [service('pending')]
    await open()
    await heading('Finding a craftsman', 2)
    await change(service('accepted'))
    await heading('محمد عبد الرحيم', 2)
  })
})

describe('the price', () => {
  it('is agreed to after a second look', async () => {
    rows = [service('quoted')]
    await open()
    const quote = within(await screen.findByRole('region', { name: 'Price quote' }))
    expect(plain(quote.getByText(/EGP/).textContent)).toBe('EGP 350')
    expect(quote.getByText('تغيير الخلاط كله')).toBeTruthy()
    expect(screen.getByText('If you say no, you pay nothing.')).toBeTruthy()
    expect(byName('Cancel request')).toBeNull()
    network.answers['rpc/approve_service_quote'] = () => ((rows = [service('approved')]), { body: null })
    await press('OK, start')
    const question = await dialog()
    expect(plain(question.getByRole('heading').textContent)).toBe('Agree to EGP 350?')
    expect(sent('approve_service_quote')).toEqual([])
    await userEvent.click(question.getByRole('button', { name: 'Yes, start' }))
    await waitFor(() => expect(current()).toMatch(/^Work in progress/))
    // The exact time names the price they saw.
    expect(sent('approve_service_quote')).toEqual([{ p_id: ID, p_quoted_at: at('14:54') }])
    expect(page()).toContain('Agreed priceEGP 350')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('is turned down after a second look', async () => {
    rows = [service('quoted')]
    await open()
    network.answers['rpc/decline_service_quote'] = () => ((rows = [service('rejected_after_quote')]), { body: null })
    await press('No, thanks')
    const question = await dialog()
    await userEvent.click(question.getByRole('button', { name: 'Yes, decline' }))
    await heading('You declined the price', 2)
    expect(sent('decline_service_quote')).toEqual([{ p_id: ID, p_quoted_at: at('14:54') }])
    expect(screen.queryByRole('link', { name: 'Call the craftsman' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Request another craftsman' }).getAttribute('href')).toBe('/services?trade=1')
  })

  it('says what it was before the craftsman changed it', async () => {
    rows = [service('quoted')]
    await open()
    await screen.findByRole('region', { name: 'Price quote' })
    expect(screen.queryByText(/^Was/)).toBeNull()
    await change(service('quoted', { quote_cents: 30_000, quoted_at: at('14:59'), quotes: [{ id: 1, quote_cents: 35_000 }, { id: 2, quote_cents: 30_000 }] }))
    await waitFor(() => expect(page()).toContain('Was EGP 350, changed by the craftsman'))
  })

  const higher = () => service('quoted', { quote_cents: 45_000, quoted_at: at('14:59'), quotes: [{ id: 1, quote_cents: 35_000 }, { id: 2, quote_cents: 45_000 }] })

  it('is asked about again if it changed while they agreed', async () => {
    rows = [service('quoted')]
    await open()
    network.answers['rpc/approve_service_quote'] = () => ((rows = [higher()]), refuse('service_quote_changed'))
    await press('OK, start')
    await userEvent.click((await dialog()).getByRole('button', { name: 'Yes, start' }))
    await heading('The price changed')
    const again = await dialog()
    expect(plain(screen.getByRole('dialog').textContent)).toContain('It was EGP 350 and is now EGP 450. Agree only if it suits you.')
    // Nothing is agreed without another press.
    expect(sent('approve_service_quote')).toHaveLength(1)
    network.answers['rpc/approve_service_quote'] = () => ((rows = [service('approved', { quote_cents: 45_000 })]), { body: null })
    await userEvent.click(again.getByRole('button', { name: /^Agree to EGP.450$/ }))
    await waitFor(() => expect(sent('approve_service_quote')[1]).toEqual({ p_id: ID, p_quoted_at: at('14:59') }))
    await waitFor(() => expect(page()).toContain('Agreed priceEGP 450'))
  })

  it('is asked about again if it changed while the question was open', async () => {
    rows = [service('quoted')]
    await open()
    await press('OK, start')
    await dialog()
    await change(higher())
    await heading('The price changed')
    await userEvent.click((await dialog()).getByRole('button', { name: 'Back' }))
    // From now on they know this one.
    await press('OK, start')
    expect(plain((await dialog()).getByRole('heading').textContent)).toBe('Agree to EGP 450?')
  })

  it('closes the question if only the words changed, or if they were about to say no', async () => {
    rows = [service('quoted')]
    await open()
    await press('OK, start')
    await dialog()
    await change(service('quoted', { quote_note: 'تنضيف بس', quoted_at: at('14:57'), quotes: [{ id: 1, quote_cents: 35_000 }, { id: 2, quote_cents: 35_000 }] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('alert').textContent).toBe('The price has changed. Check it again.')
    await press('No, thanks')
    await dialog()
    expect(screen.queryByRole('alert')).toBeNull()
    await change(higher())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(sent('decline_service_quote')).toEqual([])
  })

  it('has to be read again if the work changed with the price', async () => {
    rows = [service('quoted')]
    await open()
    await press('OK, start')
    await dialog()
    await change({ ...higher(), quote_note: 'جلدة بس، والخلاط عليك' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('alert').textContent).toBe('The price has changed. Check it again.')
    expect(screen.getByText('جلدة بس، والخلاط عليك')).toBeTruthy()
  })

  it('is not agreed to by a press that began on the one before', async () => {
    rows = [service('quoted')]
    await open()
    await press('OK, start')
    const user = userEvent.setup()
    await user.pointer({ keys: '[MouseLeft>]', target: (await dialog()).getByRole('button', { name: 'Yes, start' }) })
    await change(higher())
    await user.pointer({ keys: '[/MouseLeft]', target: await screen.findByRole('button', { name: /^Agree to/ }) })
    expect(sent('approve_service_quote')).toEqual([])
  })

  it('is no question any more when Laffa calls the request off', async () => {
    rows = [service('quoted')]
    await open()
    await press('OK, start')
    await dialog()
    await change(service('cancelled'))
    await heading('Request cancelled', 2)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('is agreed to once, although the answer got lost', async () => {
    rows = [service('quoted')]
    await open()
    network.answers['rpc/approve_service_quote'] = () => ((rows = [service('approved')]), { status: 400, body: { message: 'TypeError: fetch failed' } })
    await press('OK, start')
    await userEvent.click((await dialog()).getByRole('button', { name: 'Yes, start' }))
    await waitFor(() => expect(current()).toMatch(/^Work in progress/))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stays open to an answer after a failure, which is said', async () => {
    rows = [service('quoted')]
    await open()
    network.answers['rpc/approve_service_quote'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    await press('OK, start')
    await userEvent.click((await dialog()).getByRole('button', { name: 'Yes, start' }))
    await waitFor(async () => expect((await dialog()).getByText(/Something went wrong/)).toBeTruthy())
    expect((await dialog()).getByRole('button', { name: 'Yes, start' })).toBeTruthy()
  })
})

describe('cancelling', () => {
  it('is possible until there is a price', async () => {
    rows = [service('pending')]
    await open()
    network.answers['rpc/cancel_service'] = () => ((rows = [service('cancelled')]), { body: null })
    // The database knows who did it.
    network.answers['rpc/cancel_service'] = () => ((rows = [service('cancelled', { history: history(['pending', '14:50'], ['cancelled', '15:00', 'user-1']) })]), { body: null })
    await press('Cancel request')
    const question = await dialog()
    expect(question.getByText('We’ll stop looking, and you pay nothing.')).toBeTruthy()
    await userEvent.click(question.getByRole('button', { name: 'Cancel request' }))
    await heading('Request cancelled', 2)
    expect(page()).toContain('You cancelled the request. You can ask again any time.')
    expect(sent('cancel_service')).toEqual([{ p_id: ID }])
    expect(screen.queryByRole('list', { name: /^Plumber request/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Request another craftsman' })).toBeTruthy()
  })

  it('tells them that the craftsman hears of it', async () => {
    rows = [service('accepted')]
    await open()
    await press('Cancel request')
    expect((await dialog()).getByText(/You can cancel until they write a price/)).toBeTruthy()
  })

  it('shows the price if the craftsman was faster', async () => {
    rows = [service('accepted')]
    await open()
    network.answers['rpc/cancel_service'] = () => ((rows = [service('quoted')]), refuse('request_changed'))
    await press('Cancel request')
    await userEvent.click((await dialog()).getByRole('button', { name: 'Cancel request' }))
    await screen.findByRole('region', { name: 'Price quote' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe('This request has changed. Check where it is now.')
  })

  it('by Laffa says so, and leads to the support', async () => {
    rows = [service('cancelled')]
    await open()
    await heading('Request cancelled', 2)
    expect(page()).toContain('Laffa cancelled the request, and you pay nothing.')
    expect(screen.getByRole('link', { name: 'Contact support' }).getAttribute('href')).toBe('tel:19000')
  })
})

describe('the end', () => {
  it('says what to pay, and keeps the number of the craftsman', async () => {
    rows = [service('completed')]
    await open()
    await heading('The job is done', 2)
    expect(page()).toContain('Pay EGP 350 cash to the craftsman')
    expect(screen.getByRole('link', { name: 'Call the craftsman' })).toBeTruthy()
    expect(screen.queryByText('Updates live')).toBeNull()
    expect(live.channels).toHaveLength(0)
  })
})

it('has no empty bar at the bottom without a number for the support', async () => {
  mocks.getBootstrap.mockResolvedValue({ ...bootstrapOf(customer), supportPhone: null })
  rows = [service('completed')]
  network.answers['rpc/service_actions'] = { body: [{ can_review: false, can_complain: false }] }
  await open()
  await heading('The job is done', 2)
  await waitFor(() => expect(network.requests.some(({ path }) => path === 'rpc/service_actions')).toBe(true))
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(document.querySelector('main .sticky')).toBeNull()
})

describe('the list', () => {
  const lines = async (title: string) =>
    within(await screen.findByRole('region', { name: title })).getAllByRole('listitem').map((row) => plain(row.textContent))

  it('has the requests among the orders', async () => {
    rows = [
      service('quoted'), service('approved', { id: 'b', created_at: at('14:00') }),
      service('completed', { id: 'c', created_at: '2026-12-21T10:00:00Z', scheduled_on: '2026-12-21' }), service('cancelled', { id: 'd', created_at: '2026-12-12T10:00:00Z' }),
    ]
    await openPage('/orders')
    expect(await lines('Current')).toEqual([
      'PlumberPrice quoteTomorrow · Afternoon 12–5Price quote: EGP 350', 'PlumberIn progressTomorrow · Afternoon 12–5Agreed price: EGP 350',
    ])
    expect(await lines('Past')).toEqual(['PlumberDoneMon 21 DecEGP 350', 'PlumberCancelledSat 12 Dec'])
    expect(within(screen.getByRole('region', { name: 'Current' })).getAllByRole('link')[0]!.getAttribute('href')).toBe(`/orders/${ID}`)
  })

  it.each([['pending', 'Finding someone'], ['accepted', 'Coming'], ['rejected_after_quote', 'Declined']] as const)('says where one that is %s stands', async (status, text) => {
    rows = [service(status)]
    await openPage('/orders')
    expect(await screen.findByText(text)).toBeTruthy()
  })
})
