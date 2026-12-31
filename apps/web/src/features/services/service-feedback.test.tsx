// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from '@laffa/ui/components/toaster'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootstrapOf, choosePlace, customer, deviceOf, heading, network, NOW, openPage, press, refuse, type Request, resetBrowser, stubBrowser, written,
} from '../../test-kit'
import { ID, service, type ServiceRow, servicesOf } from './test-kit'

// What a customer says about a job once it is over, and what others said before.

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const PAGE = `/orders/${ID}`
const NAME = 'محمد عبد الرحيم'
const complaint = (more: object = {}) => ({
  id: 'c1', kind: 'overcharged', description: 'طلب 100 زيادة', status: 'open', resolution: null, created_at: '2026-12-24T12:59:00Z', ...more,
})
let row: ServiceRow
let can: { can_review: boolean; can_complain: boolean }
const wide = (isWide: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: isWide, media: query, addEventListener() {}, removeEventListener() {} })) as never
}
const plain = (text: string | null | undefined) => text?.replaceAll('\u00a0', ' ').replace(/[\u2066-\u2069]/g, '')
const card = async (name = 'Rate the craftsman') => within(await screen.findByRole('region', { name }))
const star = async (name: string) => userEvent.click((await card()).getByRole('radio', { name }))
const report = () => screen.findByRole('link', { name: 'Problem with the job?' })

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  wide(false)
  row = service('completed')
  can = { can_review: true, can_complain: true }
  resetBrowser({
    orders: { body: [] }, prescription_requests: { body: [] }, service_requests: servicesOf(() => [row]),
    'rpc/service_actions': () => ({ body: [can] }),
    'rpc/review_service': ({ body }: Request) => {
      const { p_stars, p_comment } = body as { p_stars: number; p_comment: string }
      can = { ...can, can_review: false }
      row = { ...row, review: { stars: p_stars, comment: p_comment || null, reply: null } as never }
      return { status: 204 }
    },
    'rpc/open_service_complaint': ({ body }: Request) => {
      const { p_kind, p_description } = body as { p_kind: string; p_description: string }
      can = { ...can, can_complain: false }
      row = { ...row, complaints: [complaint({ kind: p_kind, description: p_description })] as never }
      return { body: 'c1' }
    },
    '/functions/v1/upload-media': { body: { path: 'complaint_photo/1.webp' } },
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

describe('rating a craftsman', () => {
  it('begins with the stars, and the words come after them', async () => {
    await openPage(PAGE)
    expect((await card()).getByText(NAME)).toBeTruthy()
    expect((await card()).queryByRole('textbox')).toBeNull()
    expect((await card()).getByRole<HTMLButtonElement>('button', { name: 'Send rating' }).disabled).toBe(true)
    await star('5 stars')
    await userEvent.type((await card()).getByRole('textbox', { name: 'Tell others about the job (optional)' }), 'On time')
    await press('Send rating')
    const mine = await card('Thanks for your rating.')
    expect(mine.getByRole('img', { name: '5 stars' })).toBeTruthy()
    expect(mine.getByText('On time')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Rate the craftsman' })).toBeNull()
    expect(written('rpc/review_service').map(({ body }) => body)).toEqual([{ p_id: ID, p_stars: 5, p_comment: 'On time' }])
  })

  it('shows what the craftsman answered', async () => {
    can.can_review = false
    row = service('completed', { review: { stars: 4, comment: 'Good', reply: 'تحت أمرك' } })
    await openPage(PAGE)
    const mine = await card('Thanks for your rating.')
    expect(mine.getByText('Reply from the craftsman')).toBeTruthy()
    expect(mine.getByText('تحت أمرك')).toBeTruthy()
  })

  it('is thankful too when the first answer got lost, and says that it came too late', async () => {
    const sendIt = network.answers['rpc/review_service'] as (request: Request) => unknown
    network.answers['rpc/review_service'] = (request) => (sendIt(request), refuse('already_reviewed'))
    await openPage(PAGE)
    await star('4 stars')
    await press('Send rating')
    await card('Thanks for your rating.')
    cleanup()
    row = service('completed')
    can.can_review = true
    network.answers['rpc/review_service'] = () => ((can = { ...can, can_review: false }), refuse('review_closed'))
    await openPage(PAGE)
    await star('4 stars')
    await press('Send rating')
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Rate the craftsman' })).toBeNull())
  })

  it('is not asked for before the end', async () => {
    row = service('approved')
    await openPage(PAGE)
    await heading(NAME, 2)
    expect(screen.queryByRole('region', { name: 'Rate the craftsman' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Problem with the job?' })).toBeNull()
    expect(network.requests.some(({ path }) => path === 'rpc/service_actions')).toBe(false)
  })
})

describe('what others said', () => {
  const review = (n: number, more: object = {}) => ({
    request_id: `r${n}`, reviewer_name: `Customer ${n}`, stars: 5, comment: `Comment ${n}`, reply: null, created_at: `2026-12-${String(24 - n).padStart(2, '0')}T10:00:00Z`, ...more,
  })
  beforeEach(() => {
    network.answers.craftsman_reviews = ({ query }) => ({
      body: query.created_at ? [review(21)] : Array.from({ length: 20 }, (_, index) => review(index + 1, index === 0 ? { reply: 'تسلمي' } : {})),
    })
  })

  it('is a page of its own, and the way back finds what was written', async () => {
    const { href } = await openPage(PAGE)
    await star('3 stars')
    await userEvent.click(screen.getByRole('link', { name: 'Read reviews' }))
    await heading('Reviews', 1)
    expect(href()).toBe(`${PAGE}/reviews`)
    expect(network.requests.find(({ path }) => path === 'craftsman_reviews')?.query).toMatchObject({ craftsman_id: 'eq.m-1', is_hidden: 'is.false' })
    expect(within(await screen.findByRole('article', { name: 'Customer 1' })).getByText('Reply from the craftsman')).toBeTruthy()
    expect(screen.getAllByRole('article')).toHaveLength(20)
    await press('Load more')
    await screen.findByRole('article', { name: 'Customer 21' })
    await press('Back')
    expect((await card()).getByRole('radio', { name: '3 stars' }).getAttribute('aria-checked')).toBe('true')
    expect(href()).toBe(PAGE)
  })

  it('opens from a link, and leads back to the request', async () => {
    const { href } = await openPage(`${PAGE}/reviews`)
    await screen.findByRole('article', { name: 'Customer 1' })
    await press('Back')
    await heading('The job is done', 2)
    expect(href()).toBe(PAGE)
  })

  it('has no link to nothing', async () => {
    row = service('completed', { craftsman: { photo_path: null, rating_avg: null, rating_count: 0, completed_jobs: 1 } })
    await openPage(PAGE)
    await heading(NAME, 2)
    expect(screen.queryByRole('link', { name: 'Read reviews' })).toBeNull()
  })

  it('is not there without a craftsman', async () => {
    row = service('pending')
    const { href } = await openPage(`${PAGE}/reviews`)
    await heading('Finding a craftsman', 2)
    await waitFor(() => expect(href()).toBe(PAGE))
  })
})

describe('a problem with the job', () => {
  it.each([['a phone', false], ['a laptop', true]])('is reported on %s with its kinds and photos', async (_, isWide) => {
    wide(isWide)
    const { href } = await openPage(PAGE)
    await userEvent.click(await report())
    await waitFor(() => expect(document.title).toContain('Problem with the job?'))
    const form = isWide ? within(await screen.findByRole('dialog', { name: 'Problem with the job?' })) : (await heading('Problem with the job?', 1), screen)
    if (!isWide) expect(plain(document.querySelector('h1')?.parentElement?.textContent)).toContain('Plumber request #1042')
    expect(within(form.getByRole('radiogroup', { name: 'What went wrong?' })).getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      'Quality of the work', 'Late', 'Asked for more money', 'Something else',
    ])
    expect(form.getByText('Only Laffa sees this, not the craftsman.')).toBeTruthy()
    await press('Send')
    await form.findByText('Choose from the list.')
    await userEvent.click(form.getByRole('radio', { name: 'Asked for more money' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Tell us what happened' }), 'He asked for 100 more')
    fireEvent.change(form.getByLabelText('Photos', { selector: 'input' }), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } })
    await screen.findByText('Uploaded')
    await press('Send')
    const said = within(await screen.findByRole('region', { name: 'Problem: Asked for more money' }))
    expect(said.getByText('He asked for 100 more')).toBeTruthy()
    expect(said.getByText('In review')).toBeTruthy()
    expect(href()).toBe(PAGE)
    expect(written('rpc/open_service_complaint').map(({ body }) => body)).toEqual([
      { p_id: ID, p_kind: 'overcharged', p_description: 'He asked for 100 more', p_photos: ['complaint_photo/1.webp'] },
    ])
    // One at a time. Until then there is the support.
    expect(await screen.findByRole('link', { name: 'Contact support' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Problem with the job?' })).toBeNull()
  })

  it('has the answer of Laffa', async () => {
    row = service('completed', { complaints: [complaint({ kind: 'quality', status: 'resolved', resolution: 'كلّمناه' })] })
    await openPage(PAGE)
    const said = within(await screen.findByRole('region', { name: 'Problem: Quality of the work' }))
    expect(said.getByText('Resolved')).toBeTruthy()
    expect(said.getByText('كلّمناه')).toBeTruthy()
  })

  it.each([['rejected_after_quote'], ['cancelled']] as const)('can also be about one that ended without a job: %s', async (status) => {
    can.can_review = false
    row = service(status)
    await openPage(PAGE)
    await report()
    expect(screen.getByRole('link', { name: 'Request another craftsman' })).toBeTruthy()
  })

  it('is over with its time, and a link to the form leads to the request', async () => {
    can.can_complain = false
    const { href } = await openPage(`${PAGE}/problem`)
    await heading('The job is done', 2)
    await waitFor(() => expect(href()).toBe(PAGE))
    expect(screen.getByRole('link', { name: 'Contact support' })).toBeTruthy()
  })

  it('has no form while the job goes on', async () => {
    row = service('accepted')
    const { href } = await openPage(`${PAGE}/problem`)
    await heading(NAME, 2)
    await waitFor(() => expect(href()).toBe(PAGE))
  })
})
