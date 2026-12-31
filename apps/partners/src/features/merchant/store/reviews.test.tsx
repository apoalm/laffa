// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { bootstrapFor, heading, openPage, press, refuse, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { createStore } from '../test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

const review = (id: string, name: string, more: object = {}) => ({
  id, order_id: id, reviewer_name: name, stars: 3, comment: `Words of ${name}`, reply: null, is_hidden: false, created_at: '2026-12-23T10:00:00Z', ...more,
})
let db: ReturnType<typeof createStore>
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00Z') })
  db = createStore()
  Object.assign(db.store, { rating_avg: 4.6, rating_count: 210, hours: [{ weekday: 4, opens_at: '13:00:00', closes_at: '02:00:00' }] })
  db.tables.store_reviews.push(review('a', 'محمود'), review('b', 'سارة', { stars: 5, reply: 'بالهنا' }), review('c', 'علي', { is_hidden: true }))
  mocks.client.current = db.client
  mocks.getBootstrap.mockResolvedValue(bootstrapFor('merchant'))
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})
const one = async (name: string) => within(await screen.findByRole('article', { name }))

describe.each([['a laptop', true], ['a phone', false]] as const)('the reviews of a store on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('are a part of the store, with their average', async () => {
    const page = await openPage('/merchant/store')
    if (isWide) {
      // It opens its first part by itself.
      await waitFor(() => expect(page.path()).toBe('/merchant/store/details'))
      await userEvent.click(await screen.findByRole('radio', { name: 'Reviews' }))
    } else {
      const link = await screen.findByRole('link', { name: /^Reviews/ })
      expect(link.textContent).toContain('4.6 from 210')
      await userEvent.click(link)
    }
    await waitFor(() => expect(page.path()).toBe('/merchant/store/reviews'))
    await heading(isWide ? 'Store' : 'Reviews', 1)
    expect(await screen.findByText('4.6')).toBeTruthy()
    expect(screen.getByText('210 reviews')).toBeTruthy()
    expect(db.reads('store_reviews')[0]?.query).toMatchObject({ store_id: 'eq.s' })
  })

  it('have an average that is as new as they are', async () => {
    Object.assign(db.store, { rating_avg: null, rating_count: 0 })
    const page = await openPage('/merchant/store')
    if (isWide) await waitFor(() => expect(page.path()).toBe('/merchant/store/details'))
    // The first review comes while the tablet lies on the counter.
    Object.assign(db.store, { rating_avg: 4, rating_count: 3 })
    await userEvent.click(isWide ? await screen.findByRole('radio', { name: 'Reviews' }) : await screen.findByRole('link', { name: /^Reviews/ }))
    // Written as customers see it.
    expect(await screen.findByText('4.0')).toBeTruthy()
    expect(screen.getByText('3 reviews')).toBeTruthy()
  })

  it('get one answer each, and none that Laffa hid', async () => {
    await openPage('/merchant/store/reviews')
    expect((await one('سارة')).getByText('بالهنا')).toBeTruthy()
    expect((await one('سارة')).queryByRole('button')).toBeNull()
    expect((await one('علي')).getByText('Hidden')).toBeTruthy()
    expect((await one('علي')).queryByRole('button')).toBeNull()
    await userEvent.click((await one('محمود')).getByRole('button', { name: 'Reply' }))
    const sheet = within(await screen.findByRole('dialog'))
    expect(sheet.getByText('Customers read it under the comment. You reply once and it can’t be changed.')).toBeTruthy()
    await userEvent.type(sheet.getByRole('textbox'), 'حقك علينا')
    await userEvent.click(sheet.getByRole('button', { name: 'Send reply' }))
    await waitFor(async () => expect((await one('محمود')).getByText('حقك علينا')).toBeTruthy())
    expect(db.writes().map(({ path, body }) => [path, body])).toEqual([['rpc/reply_to_review', { p_id: 'a', p_reply: 'حقك علينا' }]])
  })
})

it('says so when there is none yet, and when another device was faster', async () => {
  screenSize.isWide = false
  db.state.answer = () => refuse('reply_exists')
  await openPage('/merchant/store/reviews')
  await userEvent.click((await one('محمود')).getByRole('button', { name: 'Reply' }))
  await userEvent.type(within(await screen.findByRole('dialog')).getByRole('textbox'), 'حقك علينا')
  await press('Send reply')
  await screen.findByText('You’ve already replied to this review.')
  cleanup()
  db.tables.store_reviews.length = 0
  Object.assign(db.store, { rating_avg: null, rating_count: 0 })
  await openPage('/merchant/store/reviews')
  await screen.findByText('No reviews yet')
})
