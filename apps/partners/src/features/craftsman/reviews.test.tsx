// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetSound, stubSound } from '../dashboard/sound-kit'
import { bootstrapFor, heading, openPage, refuse, screenSize, stubBrowser } from '../dashboard/test-kit'
import { createCraftsman, review, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let craftsman: ReturnType<typeof createCraftsman>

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

const card = (name: string) => screen.findByRole('article', { name })
const replyTo = async (name: string) => {
  await userEvent.click(within(await card(name)).getByRole('button', { name: 'Reply' }))
  return screen.findByRole('dialog', { name: /^Your reply to/ })
}
const send = (sheet: HTMLElement) => userEvent.click(within(sheet).getByRole('button', { name: 'Send reply' }))

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('shows what customers said, and the average', async () => {
    craftsman.db.reviews.push(
      review(3, 4, 'شغله كويس بس اتأخر'), review(2, 5, 'جه في ميعاده', { reply: 'تسلمي يا فندم' }), review(1, 1, 'كلام وحش', { is_hidden: true }), review(0, 5, null),
    )
    await openPage('/craftsman/reviews')
    const first = await card('عميل 3')
    expect(within(first).getByRole('img', { name: '4 stars' })).toBeTruthy()
    expect(within(first).getByText('شغله كويس بس اتأخر')).toBeTruthy()
    const second = await card('عميل 2')
    expect(second.textContent).toContain('Your replyتسلمي يا فندم')
    expect(within(second).queryByRole('button')).toBeNull()
    // Customers do not read it, so an answer would answer nothing.
    const hidden = await card('عميل 1')
    expect(hidden.textContent).toContain('Hidden')
    expect(hidden.textContent).toContain('Laffa hid this comment. Its stars still count.')
    expect(within(hidden).queryByRole('button')).toBeNull()
    await waitFor(() => expect(document.body.textContent).toContain('4.986 reviews · 128 jobs'))
  })

  it('replies once', async () => {
    craftsman.db.reviews.push(review(3, 4, 'اتأخر نص ساعة'))
    await openPage('/craftsman/reviews')
    const sheet = await replyTo('عميل 3')
    expect(sheet.textContent).toContain('You reply once and it can’t be changed.')
    await send(sheet)
    await within(sheet).findByText('Write a reply of 3 to 1000 characters.')
    expect(craftsman.writes()).toEqual([])
    await userEvent.type(within(sheet).getByRole('textbox'), '  حقك عليا يا فندم  ')
    await send(sheet)
    await screen.findByText('Reply sent.')
    expect(craftsman.writes()).toEqual([{ path: 'rpc/reply_to_review', body: { p_id: uuid(3), p_reply: 'حقك عليا يا فندم' } }])
    await waitFor(async () => expect((await card('عميل 3')).textContent).toContain('Your replyحقك عليا يا فندم'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Reply' })).toBeNull()
  })

  it('shows the reply that another device sent', async () => {
    craftsman.db.reviews.push(review(3, 4, 'اتأخر نص ساعة'))
    await openPage('/craftsman/reviews')
    const sheet = await replyTo('عميل 3')
    await userEvent.type(within(sheet).getByRole('textbox'), 'رد تاني')
    craftsman.db.answer = () => {
      craftsman.db.reviews[0]!.reply = 'الرد الأول'
      return refuse('reply_exists')
    }
    await send(sheet)
    await screen.findByText('You’ve already replied to this review.')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await card('عميل 3')).textContent).toContain('الرد الأول')
  })

  it('says that there is nothing yet', async () => {
    Object.assign(craftsman.db.profile, { rating_avg: null, rating_count: 0, completed_jobs: 0 })
    await openPage('/craftsman/reviews')
    await heading('No reviews yet')
    expect(document.body.textContent).not.toContain('0 reviews')
  })
})
