// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  address, bootstrapOf, choosePlace, customer, deviceOf, EVENING, heading, network, NOW, openPage, refuse, resetBrowser, SECTIONS, store, storeAnswers, storeId,
  stubBrowser, UNTIL_FOUR, written,
} from '../../test-kit'

// From the card on the page of the pharmacies to a request that was sent. follow.test.tsx has what comes after.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const UPLOAD = '/functions/v1/upload-media'
const LINK = '/functions/v1/signed-media-url'
const REQUEST = '00000000-0000-4000-e000-000000000001'
const PHARMACIES = [
  store(1, 'Mona', { section_id: 2, rating_avg: 4.9, rating_count: 132, hours: UNTIL_FOUR }), store(2, 'Nour', { section_id: 2, rating_avg: 4.7, rating_count: 88 }),
  store(3, 'Shifa', { section_id: 2, rating_avg: null, rating_count: 0 }), store(4, 'Rahma', { section_id: 2, hours: EVENING }), store(5, 'Grills'),
]
const old = (more: object = {}) => ({
  id: REQUEST, number: 1050, status: 'rejected', zone_name_ar: 'أ', zone_name_en: 'A', created_at: '2026-12-24T10:00:00Z', quoted_at: null, expires_at: null, closed_at: null,
  prep_minutes: null, customer_note: 'One box', pharmacist_note: null, status_reason: 'x', items: [], store_id: storeId(1), store_name: 'Mona', store_name_en: null,
  address_id: 'home', zone_id: 3, store: null, images: [{ image_path: 'prescription/old.webp', position: 1 }], ...more,
})

const signIn = (userId: string | null) => {
  mocks.client.current = deviceOf(userId)
  mocks.getBootstrap.mockResolvedValue(bootstrapOf(userId ? { ...customer, id: userId } : null))
}
const photos = () => screen.findByRole('region', { name: 'Prescription photos' })
const pick = async (name = 'rx.jpg') => {
  const input = (await photos()).querySelector<HTMLInputElement>('input[type=file]')
  fireEvent.change(input!, { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } })
}
const sendButton = () => screen.findByRole('button', { name: 'Send to the pharmacy' })
const isOff = (button: HTMLElement) => button.matches(':disabled, [aria-disabled="true"]')
const send = async () => {
  await waitFor(async () => expect(isOff(await sendButton())).toBe(false))
  await userEvent.click(await sendButton())
}
const sent = () => written('rpc/request_prescription').map(({ body }) => body as Record<string, unknown>)

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  let count = 0
  resetBrowser({
    stores: { body: PHARMACIES },
    customer_addresses: { body: [address('home', 'Home')] },
    orders: { body: [] },
    prescription_requests: { body: [old({ status: 'pending' })] },
    'rpc/request_prescription': { body: REQUEST },
    [UPLOAD]: () => ({ body: { path: `prescription/${(count += 1)}.webp` } }),
    [LINK]: { body: { url: 'https://private.test/rx.webp' } },
  })
  choosePlace(7, 3)
  signIn('user-1')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('the way in', () => {
  it('is on the page of the pharmacies, and on no other section', async () => {
    await openPage('/sections/pharmacies')
    const card = within(await screen.findByRole('region', { name: 'Order with a prescription' }))
    expect(card.getByRole('link', { name: 'Photograph prescription' }).getAttribute('href')).toBe('/prescription')
    expect(card.getByText('Only the pharmacy you choose sees the photo.')).toBeTruthy()
    cleanup()
    await openPage('/sections/restaurants')
    await screen.findByRole('region', { name: 'Open now' })
    expect(screen.queryByText('Order with a prescription')).toBeNull()
  })

  it('is not there while every pharmacy is closed', async () => {
    network.answers.stores = { body: [PHARMACIES[3]] }
    await openPage('/sections/pharmacies')
    await screen.findByRole('region', { name: 'Closed now' })
    expect(screen.queryByText('Order with a prescription')).toBeNull()
  })

  it.each([
    ['an open pharmacy', { section: SECTIONS[1] }, true], ['a closed one', { section: SECTIONS[1], hours: EVENING }, false], ['a restaurant', {}, false],
  ])('on the page of %s', async (_, more, isThere) => {
    Object.assign(network.answers, storeAnswers(more))
    await openPage(`/stores/${storeId(1)}`)
    await screen.findByRole('heading', { name: 'Grilled' })
    expect(screen.queryByRole('link', { name: /Order with a prescription/ })?.getAttribute('href')).toBe(isThere ? `/prescription?store=${storeId(1)}` : undefined)
  })
})

describe('sending', () => {
  it('chooses among the open pharmacies, and sends the photos with a note', async () => {
    const { href } = await openPage('/prescription')
    await heading('Order with a prescription', 1)
    const list = within(await screen.findByRole('radiogroup', { name: 'Pharmacy' }))
    expect(list.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual(['Mona', 'Nour', 'Shifa'])
    expect(list.getByRole('radio', { name: 'Mona' }).getAttribute('aria-checked')).toBe('true')
    expect(list.getByText('4.9 (132 reviews) · Open until 4 PM')).toBeTruthy()
    expect(isOff(await sendButton())).toBe(true)
    await userEvent.click(list.getByRole('radio', { name: 'Nour' }))
    await pick()
    await screen.findAllByText('Uploaded')
    await pick()
    await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(2))
    await userEvent.type(screen.getByRole('textbox', { name: 'Note for the pharmacy' }), ' One box only ')
    await send()
    await waitFor(() => expect(href()).toBe(`/orders/${REQUEST}`))
    expect(sent()).toEqual([
      {
        p_request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string, p_store_id: storeId(2), p_address_id: 'home',
        p_photos: ['prescription/1.webp', 'prescription/2.webp'], p_note: 'One box only',
      },
    ])
  })

  it('takes three photos at the most, and forgets one that was removed', async () => {
    await openPage('/prescription')
    for (const count of [1, 2, 3]) {
      await pick()
      await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(count))
    }
    expect((await photos()).querySelector('input[type=file]')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Prescription 2' }))
    await send()
    await waitFor(() => expect(sent()).toMatchObject([{ p_photos: ['prescription/1.webp', 'prescription/3.webp'] }]))
  })

  it('waits for a photo on its way, and does not go without one that failed', async () => {
    let arrive = () => {}
    network.answers[UPLOAD] = () => new Promise((resolve) => (arrive = () => resolve({ body: { path: 'prescription/1.webp' } })))
    await openPage('/prescription')
    await pick()
    await waitFor(async () => expect((await sendButton()).getAttribute('aria-busy')).toBe('true'))
    arrive()
    await screen.findAllByText('Uploaded')
    network.answers[UPLOAD] = { status: 413, body: { code: 'file_too_large' } }
    await pick()
    await screen.findByText(/too (large|big)/i)
    expect(isOff(await sendButton())).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'Remove Prescription 2' }))
    await waitFor(async () => expect(isOff(await sendButton())).toBe(false))
  })

  it('goes to the pharmacy whose page it came from, unless they change it', async () => {
    await openPage(`/prescription?store=${storeId(3)}`)
    await heading('Shifa', 2)
    expect(screen.queryByRole('radiogroup', { name: 'Pharmacy' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Change Pharmacy' }))
    expect((await screen.findByRole('radio', { name: 'Shifa' })).getAttribute('aria-checked')).toBe('true')
  })

  it('does not go to another pharmacy in silence if theirs is closed', async () => {
    await openPage(`/prescription?store=${storeId(4)}`)
    const list = within(await screen.findByRole('radiogroup', { name: 'Pharmacy' }))
    expect(list.getAllByRole('radio').some((radio) => radio.getAttribute('aria-checked') === 'true')).toBe(false)
    await pick()
    await screen.findAllByText('Uploaded')
    expect(isOff(await sendButton())).toBe(true)
  })

  it('says that no pharmacy is open', async () => {
    network.answers.stores = { body: [PHARMACIES[3], PHARMACIES[4]] }
    await openPage('/prescription')
    await screen.findByText('No pharmacy is open right now. Try again later.')
  })

  it('sends the same request again after an answer that got lost, and another one after a change', async () => {
    network.answers['rpc/request_prescription'] = { status: 400, body: { message: 'TypeError: fetch failed' } }
    await openPage('/prescription')
    await pick()
    await send()
    await screen.findByRole('alert')
    await send()
    await waitFor(() => expect(sent()).toHaveLength(2))
    await userEvent.type(screen.getByRole('textbox', { name: 'Note for the pharmacy' }), 'x')
    await send()
    await waitFor(() => expect(sent()).toHaveLength(3))
    const [first, second, third] = sent().map((body) => body.p_request_id)
    expect(second).toBe(first)
    expect(third).not.toBe(first)
  })

  it('says why it was refused, and keeps what was written', async () => {
    network.answers['rpc/request_prescription'] = refuse('too_many_prescriptions')
    await openPage('/prescription')
    await pick()
    await userEvent.type(await screen.findByRole('textbox', { name: 'Note for the pharmacy' }), 'One box')
    await send()
    expect((await screen.findByRole('alert')).textContent).toBe('You have 3 prescriptions waiting. Wait for an answer or cancel one.')
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note for the pharmacy' }).value).toBe('One box')
  })
})

describe('sending an old one again', () => {
  beforeEach(() => {
    network.answers.prescription_requests = { body: [old()] }
  })

  it('brings its photos and its note to another pharmacy', async () => {
    await openPage(`/prescription?again=${REQUEST}`)
    expect((await screen.findByRole('radio', { name: 'Nour' })).getAttribute('aria-checked')).toBe('true')
    await waitFor(async () => expect((await photos()).querySelector('img')?.src).toBe('https://private.test/rx.webp'))
    await send()
    await waitFor(() => expect(sent()).toMatchObject([{ p_store_id: storeId(2), p_photos: ['prescription/old.webp'], p_note: 'One box' }]))
  })

  it('or to the same one', async () => {
    await openPage(`/prescription?store=${storeId(1)}&again=${REQUEST}`)
    await heading('Mona', 2)
    await send()
    await waitFor(() => expect(sent()).toMatchObject([{ p_store_id: storeId(1), p_photos: ['prescription/old.webp'] }]))
  })
})

it('asks a guest to sign in first, and brings them back to their pharmacy', async () => {
  signIn(null)
  await openPage(`/prescription?store=${storeId(2)}`)
  await heading('Sign in to add your prescription')
  expect(document.querySelector('input[type=file]')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Send to the pharmacy' })).toBeNull()
  const link = screen.getByRole('link', { name: 'Sign in or sign up' })
  expect(new URL(link.getAttribute('href')!, 'https://laffa.test').searchParams.get('redirect')).toBe(`/prescription?store=${storeId(2)}`)
})
