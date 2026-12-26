// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from '@laffa/ui/components/toaster'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  bootstrapOf, choosePlace, customer, deviceOf, heading, network, NOW, openPage, press, refuse, type Reply, type Request, resetBrowser, storeAnswers,
  storeId, stubBrowser, written,
} from '../../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn<() => Promise<unknown>>(), client: { current: null as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))
// jsdom cannot draw.
vi.mock('@laffa/web-core/lib/shrink-image', () => ({ shrinkImage: async (file: Blob) => file }))

const ID = '00000000-0000-4000-a000-000000000001'
const PAGE = `/orders/${ID}`
const FORM = `${PAGE}/problem`
type Complaint = { id: string; kind: string; description: string; status: string; resolution: string | null; created_at: string }
const complaint = (more: Partial<Complaint> = {}): Complaint => ({
  id: 'c1', kind: 'missing_item', description: 'الليمون مجاش', status: 'open', resolution: null, created_at: '2026-12-24T12:59:00Z', ...more,
})
/** What the database has now. */
let now: { complaints: Complaint[]; canReview: boolean; canComplain: boolean; status: string }
const answerOrder = (): Reply => ({
  body: [{
    id: ID, number: 1042, status: now.status, store_id: storeId(1), store_name: 'مشويات', store_name_en: 'Grills', center_id: 7,
    created_at: '2026-12-24T12:14:00Z', store: null, payment: { cash_due_cents: 11_500 }, items: [], customer_id: 'user-1', zone_name_ar: 'الحمراء',
    zone_name_en: 'El Hamra', items_original_cents: 10_000, items_discount_cents: 0, offer_discount_cents: 0, delivery_fee_cents: 1500,
    delivery_minutes: 10, prep_minutes: 20, accepted_at: '2026-12-24T12:16:00Z', driver_name: 'أحمد', driver_phone: null, note: null, status_reason: null,
    failure: null, contact: null, history: [{ id: 1, to_status: now.status, created_at: '2026-12-24T12:49:00Z', actor_id: 'driver' }],
    complaints: now.complaints,
  }],
})

const wide = (isWide: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: isWide, media: query, addEventListener() {}, removeEventListener() {} })) as never
}
const send = () => press('Send')
const text = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Tell us what happened' })
const rating = async () => within(await screen.findByRole('region', { name: 'Rate your order' }))
const isGone = (name: string) => waitFor(() => expect(screen.queryByRole('region', { name })).toBeNull())
const report = () => screen.findByRole('link', { name: 'Problem with your order?' })
const pick = (name = 'a.jpg') => fireEvent.change(screen.getByLabelText('Photos', { selector: 'input' }), { target: { files: [new File(['x'], name, { type: 'image/jpeg' })] } })

beforeAll(() => {
  stubBrowser()
  URL.createObjectURL = () => 'blob:photo'
  URL.revokeObjectURL = () => {}
})
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  wide(false)
  now = { complaints: [], canReview: true, canComplain: true, status: 'delivered' }
  let uploads = 0
  resetBrowser({
    ...storeAnswers(),
    orders: answerOrder,
    'rpc/order_actions': () => ({ body: [{ can_review: now.canReview, can_complain: now.canComplain }] }),
    'rpc/review_order': () => {
      now.canReview = false
      return { status: 204 }
    },
    'rpc/open_complaint': ({ body }: Request) => {
      const { p_kind, p_description } = body as { p_kind: string; p_description: string }
      now = { ...now, canComplain: false, complaints: [complaint({ kind: p_kind, description: p_description })] }
      return { body: 'c1' }
    },
    '/functions/v1/upload-media': () => ({ body: { path: `complaint_photo/${(uploads += 1)}.webp` } }),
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

describe('rating an order', () => {
  const star = async (group: string | RegExp, name: string) => userEvent.click(within(within(await screen.findByRole('region', { name: 'Rate your order' })).getByRole('radiogroup', { name: group })).getByRole('radio', { name }))

  it('waits for the stars of the store, and does without those of the driver', async () => {
    await openPage(PAGE)
    const card = await rating()
    expect(card.getByRole<HTMLButtonElement>('button', { name: 'Send rating' }).disabled).toBe(true)
    await star(/Courier/, '3 stars')
    expect(card.getByRole<HTMLButtonElement>('button', { name: 'Send rating' }).disabled).toBe(true)
    await star(/Courier/, '3 stars')
    await star('Grills', '5 stars')
    await press('Send rating')
    await isGone('Rate your order')
    expect(written('rpc/review_order').map(({ body }) => body)).toEqual([{ p_order_id: ID, p_store_stars: 5, p_comment: '' }])
    expect(await screen.findByText('Thanks for your rating.')).toBeTruthy()
  })

  it('sends all of it', async () => {
    await openPage(PAGE)
    await star('Grills', '4 stars')
    await star(/Courier/, '1 star')
    await userEvent.type((await rating()).getByRole('textbox'), 'Hot and fast')
    await press('Send rating')
    await isGone('Rate your order')
    expect(written('rpc/review_order')[0]?.body).toEqual({ p_order_id: ID, p_store_stars: 4, p_comment: 'Hot and fast', p_driver_stars: 1 })
  })

  it('is thankful too when the first answer got lost', async () => {
    network.answers['rpc/review_order'] = () => {
      now.canReview = false
      return refuse('already_reviewed')
    }
    await openPage(PAGE)
    await star('Grills', '4 stars')
    await press('Send rating')
    await isGone('Rate your order')
    expect(await screen.findByText('Thanks for your rating.')).toBeTruthy()
  })

  it('keeps what was written when it did not work', async () => {
    network.answers['rpc/review_order'] = refuse()
    await openPage(PAGE)
    await star('Grills', '4 stars')
    await userEvent.type((await rating()).getByRole('textbox'), 'Hot')
    await press('Send rating')
    expect((await (await rating()).findByRole('alert')).textContent).toMatch(/went wrong/)
    expect((await rating()).getByRole<HTMLTextAreaElement>('textbox').value).toBe('Hot')
  })

  it('says that it came too late', async () => {
    network.answers['rpc/review_order'] = () => {
      now.canReview = false
      return refuse('review_closed')
    }
    await openPage(PAGE)
    await star('Grills', '4 stars')
    await press('Send rating')
    await isGone('Rate your order')
    expect(await screen.findByText(/too late|no longer|over|closed|ended/i)).toBeTruthy()
    expect(screen.queryByText('Thanks for your rating.')).toBeNull()
  })

  it('is asked for once, and only after the delivery', async () => {
    now.canReview = false
    await openPage(PAGE)
    await report()
    expect(screen.queryByRole('region', { name: 'Rate your order' })).toBeNull()
    cleanup()
    now = { ...now, status: 'picked_up', canReview: true }
    network.requests = []
    await openPage(PAGE)
    await heading('The courier is on the way')
    expect(network.requests.some(({ path }) => path === 'rpc/order_actions')).toBe(false)
  })
})

describe('reporting a problem', () => {
  const fill = async () => {
    await userEvent.click(await screen.findByRole('radio', { name: 'Missing item' }))
    await userEvent.type(text(), 'The juice is missing')
  }

  it('has a page of its own on a phone, and comes back to the order', async () => {
    const page = await openPage(PAGE)
    await userEvent.click(await report())
    expect(page.href()).toBe(FORM)
    expect((await heading('Problem with your order?', 1)).parentElement?.textContent).toContain('Order #1042')
    expect(screen.queryByRole('dialog')).toBeNull()
    await fill()
    await send()
    await waitFor(() => expect(page.href()).toBe(PAGE))
    expect(written('rpc/open_complaint').map(({ body }) => body)).toEqual([
      { p_order_id: ID, p_kind: 'missing_item', p_description: 'The juice is missing', p_photos: [] },
    ])
    const card = within(await screen.findByRole('region', { name: 'Problem: Missing item' }))
    expect(card.getByText('In review')).toBeTruthy()
    expect(card.getByText('The juice is missing')).toBeTruthy()
    expect(card.getByText('We’ll answer you here on this page.')).toBeTruthy()
    expect(await screen.findByText('We got your report.')).toBeTruthy()
    // One at a time.
    expect(screen.queryByRole('link', { name: 'Problem with your order?' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Contact support' })).toBeTruthy()
  })

  it('stands over the order on a wide screen, and keeps what was written', async () => {
    wide(true)
    const page = await openPage(PAGE)
    await userEvent.click(await report())
    const dialog = within(await screen.findByRole('dialog', { name: 'Problem with your order?' }))
    await fill()
    await userEvent.click(dialog.getByRole('button', { name: 'Close' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(page.href()).toBe(PAGE)
    await userEvent.click(await report())
    await screen.findByRole('dialog')
    expect(text().value).toBe('The juice is missing')
    await send()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(written('rpc/open_complaint')).toHaveLength(1)
  })

  it('says what is missing', async () => {
    await openPage(FORM)
    await heading('Problem with your order?', 1)
    await send()
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toEqual([
      expect.stringMatching(/choose/i), expect.stringMatching(/3 to 1,?000/),
    ])
    expect(written('rpc/open_complaint')).toHaveLength(0)
  })

  it('takes three photos, and one can be taken away', async () => {
    await openPage(FORM)
    await fill()
    for (let count = 1; count <= 3; count += 1) {
      pick()
      await waitFor(() => expect(screen.getAllByText('Uploaded')).toHaveLength(count))
    }
    expect(screen.queryByLabelText('Photos', { selector: 'input' })).toBeNull()
    await userEvent.click(screen.getAllByRole('button', { name: /Remove/ })[1] as HTMLElement)
    expect(screen.getByLabelText('Photos', { selector: 'input' })).toBeTruthy()
    await send()
    await waitFor(() => expect(written('rpc/open_complaint')).toHaveLength(1))
    expect(written('rpc/open_complaint')[0]?.body).toMatchObject({ p_photos: ['complaint_photo/1.webp', 'complaint_photo/3.webp'] })
    expect(written('/functions/v1/upload-media').map(({ body }) => (body as { kind: string }).kind)).toEqual(Array(3).fill('complaint_photo'))
  })

  it('waits for a photo that is still on its way', async () => {
    let answer: (reply: Reply) => void = () => {}
    network.answers['/functions/v1/upload-media'] = () => new Promise<Reply>((resolve) => (answer = resolve))
    await openPage(FORM)
    await fill()
    pick()
    await screen.findByText('Uploading the photo')
    await send()
    expect((await screen.findByRole('alert')).textContent).toMatch(/upload/i)
    expect(written('rpc/open_complaint')).toHaveLength(0)
    await act(async () => answer({ body: { path: 'complaint_photo/9.webp' } }))
    await screen.findByText('Uploaded')
    expect(screen.queryByRole('alert')).toBeNull()
    await send()
    await waitFor(() => expect(written('rpc/open_complaint')).toHaveLength(1))
  })

  it('knows its own report after the first answer got lost', async () => {
    network.answers['rpc/open_complaint'] = () => {
      now = { ...now, canComplain: false, complaints: [complaint()] }
      return refuse('complaint_exists')
    }
    const page = await openPage(FORM)
    await fill()
    await send()
    await waitFor(() => expect(page.href()).toBe(PAGE))
    expect(await screen.findByRole('region', { name: 'Problem: Missing item' })).toBeTruthy()
    expect(await screen.findByText('We got your report.')).toBeTruthy()
  })

  it('says so when the time ends while somebody writes', async () => {
    const page = await openPage(FORM)
    await fill()
    now.canComplain = false
    await act(async () => void window.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(page.href()).toBe(PAGE))
    expect(await screen.findAllByText(/time to report this order is over|over\. Contact support/i)).toHaveLength(1)
  })

  it('stays open when it did not work', async () => {
    network.answers['rpc/open_complaint'] = refuse()
    const page = await openPage(FORM)
    await fill()
    await send()
    expect((await screen.findByRole('alert')).textContent).toMatch(/went wrong/)
    expect(page.href()).toBe(FORM)
    expect(text().value).toBe('The juice is missing')
  })

  it.each([['resolved', 'Resolved'], ['rejected', 'Closed']])('shows the answer of an admin: %s', async (status, badge) => {
    now = { ...now, complaints: [complaint({ status, resolution: 'You are right. Sorry.' })] }
    await openPage(PAGE)
    const card = within(await screen.findByRole('region', { name: 'Problem: Missing item' }))
    expect(card.getByText(badge)).toBeTruthy()
    expect(card.getByText('You are right. Sorry.')).toBeTruthy()
    expect(card.queryByText('We’ll answer you here on this page.')).toBeNull()
  })

  it('leads to support when the time is over', async () => {
    now.canComplain = false
    const page = await openPage(FORM)
    await waitFor(() => expect(page.href()).toBe(PAGE))
    expect((await screen.findByRole('link', { name: 'Contact support' })).getAttribute('href')).toBe('tel:19000')
    cleanup()
    mocks.getBootstrap.mockResolvedValue({ ...bootstrapOf(customer), supportPhone: null })
    await openPage(PAGE)
    await rating()
    expect(screen.queryByRole('link', { name: /support|Problem/ })).toBeNull()
  })
})
