// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { chimes, lock, resetSound, show, sound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, heading, openPage, press, refuse, screenSize, stubBrowser } from '../dashboard/test-kit'
import { BROKEN, byLaffa, createCraftsman, job, offer, uuid } from './test-kit'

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
  toast.dismiss()
  vi.useRealTimers()
})

const SOUND = 'Turn on the sound'
const TAKEN = 'This request was taken. See the next one.'
/** Prices keep their currency on the same line. */
const plain = (text: string | null) => text?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const available = () => screen.getByRole('switch', { name: 'Available for requests' })
const card = (n: number) => screen.findByRole('article', { name: `Plumber, Zone ${n}` })
const cards = () => screen.queryAllByRole('article').map((one) => one.getAttribute('aria-label'))
const accept = async (n: number) => {
  await userEvent.click(within(await card(n)).getByRole('button', { name: 'Accept request' }))
  return screen.findByRole('dialog', { name: 'Take this request?' })
}
const confirm = (sheet: HTMLElement) => userEvent.click(within(sheet).getByRole('button', { name: 'Yes, I’ll take it' }))
const turnOnSound = async () => {
  await press(SOUND)
  await waitFor(() => expect(screen.queryByRole('button', { name: SOUND })).toBeNull())
}

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('starts with one press: available, with the sound on', async () => {
    craftsman.db.isAvailable = false
    craftsman.db.offers.push(offer(1))
    await openPage('/craftsman')
    await screen.findByText('You’re not available')
    expect(cards()).toEqual([])
    await press('Start receiving requests')
    await card(1)
    expect(craftsman.writes()).toEqual([{ path: 'craftsmen', body: { is_available: true } }])
    expect(available().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('You’ll hear a sound with each new request. Keep this page open.')).toBeTruthy()
    expect(lock.isHeld).toBe(true)
    // What was there already is no news.
    expect(chimes()).toBe(0)
    await userEvent.click(available())
    await screen.findByText('You’re not available')
    expect(craftsman.db.isAvailable).toBe(false)
    expect(lock.isHeld).toBe(false)
  })

  it('does not say that it will be heard if the browser keeps the sound', async () => {
    craftsman.db.isAvailable = false
    sound.canResume = false
    await openPage('/craftsman/requests')
    await screen.findByText('You’re not available')
    await press('Start receiving requests')
    await screen.findByRole('button', { name: SOUND }, { timeout: 3000 })
    expect(screen.getByText('But the sound is off, so you may miss a request.')).toBeTruthy()
  })

  it('plays once for a new request, also while nobody looks, and not again for the same', async () => {
    craftsman.db.offers.push(offer(1))
    await openPage('/craftsman/requests')
    await card(1)
    await turnOnSound()
    await show(true)
    await change(() => craftsman.db.offers.push(offer(2)))
    await card(2)
    expect(chimes()).toBe(1)
    await change(() => {})
    await change(() => craftsman.db.offers.shift())
    await waitFor(() => expect(cards()).toEqual(['Plumber, Zone 2']))
    expect(chimes()).toBe(1)
  })

  it('shows the trade, the area, the problem, the photos and the time, and nothing about the customer', async () => {
    craftsman.db.offers.push(
      offer(1),
      offer(2, { trade_id: 2, timing: 'now', scheduled_on: null, scheduled_period: null }),
    )
    craftsman.db.photos.push({ request_id: uuid(1), photo_path: 'service_photo/1.webp' }, { request_id: uuid(1), photo_path: 'service_photo/2.webp' })
    await openPage('/craftsman/requests')
    const first = await card(1)
    for (const text of ['Plumber', 'Zone 1', 'حنفية بتنقط 1', 'Tomorrow · Afternoon 12–5', '5 minutes ago']) expect(within(first).getByText(text)).toBeTruthy()
    await waitFor(() => expect(within(first).getAllByRole('button', { name: /^Enlarge Photo/ })).toHaveLength(2))
    const second = await screen.findByRole('article', { name: 'AC repair, Zone 2' })
    expect(within(second).getByText('Now')).toBeTruthy()
    expect(within(second).queryByRole('button', { name: /^Enlarge Photo/ })).toBeNull()
    expect(document.body.textContent).not.toMatch(/منى|\+?2010000|شارع/)
  })

  it('takes a request after a question that says where and when', async () => {
    craftsman.db.offers.push(offer(1))
    const page = await openPage('/craftsman/requests')
    const sheet = await accept(1)
    expect(plain(sheet.textContent)).toContain('You’ll go to Zone 1, tomorrow in the afternoon, 12–5. After you accept, you see the customer’s name, phone and address.')
    expect(sheet.textContent).toContain('The visit is free.')
    expect(craftsman.writes()).toEqual([])
    await confirm(sheet)
    await waitFor(() => expect(page.path()).toBe(`/craftsman/requests/${uuid(1)}`))
    await screen.findByText('Request #1001 is yours.')
    expect(craftsman.writes()).toEqual([{ path: 'rpc/claim_service', body: { p_id: uuid(1) } }])
  })

  it('asks the same about one for now', async () => {
    craftsman.db.offers.push(offer(1, { timing: 'now', scheduled_on: null, scheduled_period: null }))
    await openPage('/craftsman/requests')
    expect(plain((await accept(1)).textContent)).toContain('You’ll go to Zone 1 now.')
  })

  it('knows that it has the request when only the answer got lost', async () => {
    craftsman.db.offers.push(offer(1))
    const page = await openPage('/craftsman/requests')
    const sheet = await accept(1)
    craftsman.db.answer = () => {
      craftsman.db.answer = null
      craftsman.db.offers.shift()
      craftsman.db.jobs.push(job(1, 'accepted'))
      return { status: 500, body: {} }
    }
    await confirm(sheet)
    await waitFor(() => expect(page.path()).toBe(`/craftsman/requests/${uuid(1)}`), { timeout: 3000 })
  })

  it('says that somebody was faster, and reads the list again', async () => {
    craftsman.db.offers.push(offer(1), offer(2))
    await openPage('/craftsman/requests')
    const sheet = await accept(1)
    craftsman.db.answer = () => {
      craftsman.db.offers.shift()
      return refuse('request_taken')
    }
    await confirm(sheet)
    await screen.findByText(TAKEN)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cards()).toEqual(['Plumber, Zone 2'])
  })

  it('says so too while the question is still open', async () => {
    craftsman.db.offers.push(offer(1))
    await openPage('/craftsman/requests')
    await accept(1)
    await change(() => craftsman.db.offers.shift())
    await screen.findByText(TAKEN)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('never says that somebody took a request that is with the craftsman', async () => {
    craftsman.db.offers.push(offer(1))
    const page = await openPage('/craftsman/requests')
    await accept(1)
    // The answer got lost. The offers are read again first, and the list of what they have is still the one from before.
    craftsman.db.answerRead = (path, query) => (path === 'service_requests' && !query.id ? { body: [] } : undefined)
    await change(() => {
      craftsman.db.offers.shift()
      craftsman.db.jobs.push(job(1, 'accepted'))
    })
    await waitFor(() => expect(page.path()).toBe(`/craftsman/requests/${uuid(1)}`))
    expect(screen.queryByText(TAKEN)).toBeNull()
  })

  it('does not say that somebody took a request that another one of theirs hides', async () => {
    const now = { timing: 'now', scheduled_on: null, scheduled_period: null }
    craftsman.db.offers.push(offer(1, now))
    await openPage('/craftsman/requests')
    await accept(1)
    // An admin gives them one for now, so nobody offers them another.
    await change(() => craftsman.db.jobs.push(job(8, 'accepted', { ...now, ...byLaffa })))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await screen.findByText(/^You have an open “now” request/)
    expect(screen.queryByText(TAKEN)).toBeNull()
  })

  it('says nothing about a request while it cannot know', async () => {
    craftsman.db.offers.push(offer(1))
    await openPage('/craftsman/requests')
    await accept(1)
    craftsman.db.answerRead = (path, query) => (path === 'service_requests' && query.id ? BROKEN : undefined)
    await change(() => craftsman.db.offers.shift())
    await heading('No requests available')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(TAKEN)).toBeNull()
  })

  it('says why nothing shows up, and notices when that changes', async () => {
    const page = await openPage('/craftsman/requests?tab=available')
    await heading('No requests available')
    expect(screen.getByText('When somebody in El Qusiya asks for Plumber or AC repair, you’ll hear the sound and see it here.')).toBeTruthy()
    await change(() => craftsman.db.offers.push(offer(1), offer(2, { timing: 'now', scheduled_on: null, scheduled_period: null })))
    await card(2)
    // One for now is with them, so only the scheduled ones are left, and it says so.
    await change(() => craftsman.db.jobs.push(job(8, 'accepted', { timing: 'now', scheduled_on: null, scheduled_period: null })))
    await screen.findByText(/^You have an open “now” request, so only scheduled ones show/)
    expect(cards()).toEqual(['Plumber, Zone 1'])
    await change(() => void (craftsman.db.subscription.status = 'expired'))
    await heading('Your subscription has stopped')
    expect(plain(document.body.textContent)).toContain('It’s EGP 100 a month. Add money and requests show up again.')
    // There is nothing to switch on: it would not help. And what is with them stays.
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Mine 1' })).toBeTruthy()
    // Another phone of theirs stops.
    await change(() => {
      craftsman.db.subscription.status = 'active'
      craftsman.db.isAvailable = false
    })
    await screen.findByText('You’re not available')
    expect(page.path()).toBe('/craftsman/requests')
  })

  it('shows what an admin gave them above every other page until they open it, and plays once', async () => {
    const page = await openPage('/craftsman/requests/' + uuid(9))
    await screen.findByText('This request isn’t with you any more.')
    if (!isWide) await turnOnSound()
    else await press(SOUND)
    await waitFor(() => expect(lock.isHeld).toBe(true))
    await change(() => craftsman.db.jobs.push(job(1, 'accepted', byLaffa)))
    const bar = await screen.findByRole('region', { name: 'Laffa gave you request #1001' })
    expect(plain(bar.textContent)).toContain('Plumber, El Hamra, Tomorrow · Afternoon 12–5')
    expect(chimes()).toBe(1)
    await userEvent.click(within(bar).getByRole('button', { name: 'Open' }))
    await waitFor(() => expect(page.path()).toBe(`/craftsman/requests/${uuid(1)}`))
    expect(screen.queryByRole('region', { name: /^Laffa gave you/ })).toBeNull()
  })

  it('warns while the requests cannot be read, and catches up', async () => {
    await openPage('/craftsman/requests')
    await heading('No requests available')
    craftsman.db.isDown = true
    await change(() => craftsman.db.offers.push(offer(1)))
    await screen.findByText('Not connected.', undefined, { timeout: 9000 })
    expect(screen.getByText('You’ll hear new requests once you’re connected.')).toBeTruthy()
    expect(document.body.textContent).toContain('You may miss a request.')
    craftsman.db.isDown = false
    await change(() => {})
    await card(1)
    expect(screen.queryByText('Not connected.')).toBeNull()
  }, 15_000)

  it('finds a request that realtime did not tell about', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true })
    await openPage('/craftsman/requests')
    await heading('No requests available')
    await show(true)
    craftsman.db.offers.push(offer(1))
    await act(async () => void (await vi.advanceTimersByTimeAsync(16_000)))
    await card(1)
  })

  it('leads somebody who is suspended to the page that says so, and makes up nothing about the requests', async () => {
    craftsman.db.jobs.push(job(8, 'accepted'))
    const page = await openPage('/craftsman/requests')
    await screen.findByRole('radio', { name: 'Mine 1' })
    const active = bootstrapFor('craftsman')
    mocks.getBootstrap.mockResolvedValue({ ...active, profile: { ...active.profile!, status: 'suspended' } })
    craftsman.db.answerRead = (path) => (path === 'rpc/my_crafting' ? refuse('not_allowed') : { body: [] })
    await change(() => {})
    await heading('Your account is suspended')
    expect(page.path()).toBe('/suspended')
    expect(screen.queryByText(/any more/)).toBeNull()
  })

  it('opens with what is in hand, and stops everything when the dashboard is left', async () => {
    craftsman.db.jobs.push(job(8, 'accepted'))
    await openPage('/craftsman')
    await screen.findByRole('radio', { name: 'Mine 1', checked: true })
    await turnOnSound()
    expect(craftsman.isListening()).toBe(true)
    cleanup()
    await waitFor(() => expect(lock.isHeld).toBe(false))
    expect(sound.isClosed).toBe(true)
    expect(craftsman.isListening()).toBe(false)
  })

  it('says when the dashboard cannot be loaded', async () => {
    craftsman.db.isDown = true
    await openPage('/craftsman/requests')
    const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 9000 })
    craftsman.db.isDown = false
    await userEvent.click(retry)
    await heading('No requests available')
  }, 15_000)
})
