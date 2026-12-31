// @vitest-environment jsdom
import { toast } from '@laffa/ui/components/toaster'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { adminBootstrap, findRow, heading, openPage, press, refuse, resize, row, screenSize, stubBrowser } from '../../dashboard/test-kit'
import { complaint, createDesk, CUSTOMER, jobComplaint, uuid } from './test-kit'

const mocks = vi.hoisted(() => ({ getBootstrap: vi.fn(), client: { current: undefined as unknown } }))
vi.mock('../../../lib/bootstrap.functions', () => ({ getBootstrap: mocks.getBootstrap }))
vi.mock('@laffa/web-core/lib/supabase.browser', () => ({ getBrowserClient: () => mocks.client.current }))

let desk: ReturnType<typeof createDesk>
beforeAll(stubBrowser)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-26T14:00:00Z') })
  screenSize.isWide = true
  desk = createDesk()
  desk.db.complaints = [complaint(1), complaint(2, { kind: 'refund_refused', created_at: new Date(Date.now() - 2 * 3_600_000).toISOString() })]
  mocks.client.current = desk.client
  mocks.getBootstrap.mockResolvedValue(adminBootstrap)
})
afterEach(() => {
  cleanup()
  toast.dismiss()
  vi.useRealTimers()
})

/** Without what keeps a price on one line, and a name apart from the text around it. */
const plain = (element: Element | null | undefined) => element?.textContent?.replaceAll('\u00A0', ' ').replace(/[\u2066-\u2069]/g, '')
const button = (name: string | RegExp) => screen.queryByRole('button', { name })
const words = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: /^Answer\. The (customer|driver) reads it/ })
const amount = () => screen.getByRole<HTMLInputElement>('textbox', { name: /^Refund to the customer/ })
const say = async (text: string) => {
  await userEvent.clear(words())
  await userEvent.type(words(), text)
}
const open = async (n: number) => {
  const page = await openPage(`/admin/complaints/${uuid(n)}`)
  await screen.findByText('What happened')
  return page
}
const answers = () => desk.writes().map(({ body }) => body)

describe.each([['a laptop', true], ['a phone', false]] as const)('on %s', (_, isWide) => {
  beforeEach(() => {
    screenSize.isWide = isWide
  })

  it('lists those that wait, and counts them in the navigation', async () => {
    await openPage('/admin/complaints')
    await heading('Complaints', 1)
    expect(plain(await findRow('Missing item'))).toMatch(/40 min.*Order #1001, Grills 1.*منى أحمد, Customer/)
    expect(plain(row('The store didn’t repay'))).toMatch(/2 hours.*Order #1002, Grills 2.*محمود سيد, Driver/)
    expect(screen.getByRole('radio', { name: 'Open 2' }).getAttribute('aria-checked')).toBe('true')
    const nav = within(screen.getByRole('navigation'))
    expect(nav.getByRole('link', { name: isWide ? /^Complaints ?2 complaints to answer$/ : /^More ?2 complaints to answer$/ }).getAttribute('aria-current')).toBe('page')
  })

  it('has those about jobs among them, by either side', async () => {
    desk.db.complaints = [jobComplaint(3), jobComplaint(4, { kind: 'not_paid' }), complaint(1)]
    await openPage('/admin/complaints')
    expect(plain(await findRow('Asked for more money'))).toMatch(/40 min.*Plumber request #1003.*منى أحمد, Customer/)
    expect(plain(row('The customer didn’t pay'))).toMatch(/Plumber request #1004.*محمد عبد الرحيم, Craftsman/)
    expect(screen.getByRole('radio', { name: 'Open 3' })).toBeTruthy()
  })

  it('shows one about a job with both sides, and answers it without any money', async () => {
    desk.db.complaints = [jobComplaint(3)]
    await open(3)
    const text = plain(document.body)
    for (const part of ['طلب 100 زيادة', 'El Hamra', 'شارع المدارس', 'Cancelled 1 time after accepting', '2 complaints before', 'Plumber request #1003', 'Agreed priceEGP 350', 'The workتغيير الخلاط كله']) expect(text).toContain(part)
    expect(screen.getByRole('link', { name: 'Call the customer, منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(screen.getByRole('link', { name: 'Call محمد عبد الرحيم' }).getAttribute('href')).toBe('tel:+201000000007')
    expect(screen.getByRole('link', { name: 'Open request' }).getAttribute('href')).toContain(`/admin/orders/${uuid(203)}`)
    expect(screen.getByText('It was paid in cash outside Laffa, so the answer has no money.')).toBeTruthy()
    expect([amount, () => screen.getByRole('switch')].map((find) => { try { return find() } catch { return null } })).toEqual([null, null])
    await press('Send answer')
    await screen.findByText(/Write an answer/)
    await say('كلّمنا الصنايعي')
    await press('Send answer')
    await screen.findByText('Answer sent.')
    expect(answers()).toEqual([{ p_complaint_id: uuid(3), p_accept: true, p_answer: 'كلّمنا الصنايعي', p_refund_cents: 0, p_charge_store: false }])
  })

  it('says to a craftsman what they will read, and refuses without money too', async () => {
    desk.db.complaints = [jobComplaint(4, { kind: 'not_paid' })]
    await open(4)
    expect(screen.getByRole('textbox', { name: 'Answer. The craftsman reads it' })).toBeTruthy()
    // What customers said about them is no answer to this.
    expect(plain(document.body)).toMatch(/محمد عبد الرحيم ?Wrote the complaint/)
    expect(plain(document.body)).not.toContain('complaints before')
    await userEvent.type(screen.getByRole('textbox'), 'العميل دفع')
    await press('Reject complaint')
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Reject complaint' }))
    await waitFor(() => expect(answers()).toEqual([{ p_complaint_id: uuid(4), p_accept: false, p_answer: 'العميل دفع', p_refund_cents: 0, p_charge_store: false }]))
  })

  it('shows what was answered about a job', async () => {
    desk.db.complaints = [jobComplaint(3, { status: 'resolved', resolution: 'السعر 350 بس', resolved_at: '2026-12-26T13:00:00Z', by: { full_name: 'Hoda' } })]
    await openPage(`/admin/complaints/${uuid(3)}?tab=done`)
    await screen.findByText('السعر 350 بس')
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('shows a complaint of a customer with all that an answer needs', async () => {
    await open(1)
    expect(screen.getByText('ليمون بالنعناع مجاش')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Enlarge photo 1' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enlarge photo 2' })).toBeTruthy()
    const text = plain(document.body)
    for (const part of ['Didn’t receive 3 orders before', 'The customer paidEGP 267', 'كفتة مشوية', 'EGP 227', 'EGP 25', 'Delivery feeEGP 15', 'Up to EGP 267']) expect(text).toContain(part)
    expect(screen.getByRole('link', { name: 'Call the customer, منى أحمد' }).getAttribute('href')).toBe('tel:+201000000001')
    expect(screen.getByRole('link', { name: 'Call the store, Grills 1' }).getAttribute('href')).toBe('tel:0880000001')
    expect(screen.getByRole('link', { name: 'Open order' }).getAttribute('href')).toContain(`/admin/orders/${uuid(101)}`)
    expect(screen.getByRole('link', { name: 'Customer page' }).getAttribute('href')).toBe(`/admin/customers/${CUSTOMER}`)
  })

  it('sends an answer with money that the store pays', async () => {
    const page = await open(1)
    expect(button('Send answer')).toBeTruthy()
    expect(screen.queryByRole('switch', { name: 'Take it from the store' })).toBeNull()
    await say('عندك حق، رجعنالك تمنه')
    await userEvent.type(amount(), '25')
    expect(plain(button(/^Send answer and refund/))).toBe('Send answer and refund EGP 25')
    await userEvent.click(screen.getByRole('switch', { name: 'Take it from the store' }))
    expect(plain(document.body)).toContain('It sees “Refund for order #1001”, not the complaint or the photos.')
    await userEvent.click(button(/^Send answer and refund/)!)
    await screen.findByText('Answer sent.')
    expect(answers()).toEqual([{ p_complaint_id: uuid(1), p_accept: true, p_answer: 'عندك حق، رجعنالك تمنه', p_refund_cents: 2500, p_charge_store: true }])
    // The next one is beside the list already. A phone goes back to the list.
    await waitFor(() => expect(page.path()).toBe(isWide ? `/admin/complaints/${uuid(2)}` : '/admin/complaints'))
  })

  it('repays a driver, and closes the order for them', async () => {
    await open(2)
    expect(plain(document.body)).toContain('Paid the store EGP 252')
    expect(screen.getByText('Hasn’t confirmed the return')).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: /^Refund/ })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Take it from the store' })).toBeNull()
    await say('رجعنالك فلوسك')
    await userEvent.click(screen.getByRole('switch', { name: /^Repay the driver/ }))
    expect(plain(button(/^Send answer and repay/))).toBe('Send answer and repay EGP 252')
    await userEvent.click(button(/^Send answer and repay/)!)
    await screen.findByText('Answer sent.')
    expect(answers()).toMatchObject([{ p_complaint_id: uuid(2), p_refund_cents: 25_200, p_charge_store: false }])
  })

  it('is empty when everybody has an answer', async () => {
    desk.db.complaints = []
    await openPage('/admin/complaints')
    await screen.findByText('No complaints to answer')
    await userEvent.click(screen.getByRole('radio', { name: 'Answered' }))
    await screen.findByText('No answered complaints yet')
  })
})

describe('an answer', () => {
  it('is not sent with more than the customer paid, or without words', async () => {
    await open(1)
    await userEvent.type(amount(), '267.01')
    await userEvent.click(button(/^Send answer/)!)
    await screen.findByText('The amount is more than the customer paid.')
    expect(screen.getByText('Write an answer of 3 to 1,000 characters.')).toBeTruthy()
    expect(answers()).toEqual([])
  })

  it('may give back only what another complaint left', async () => {
    desk.db.complaints = [complaint(1, {}, { entries: [{ type: 'refund', amount_cents: 10_000, complaint_id: 'other' }] })]
    await open(1)
    expect(plain(document.body)).toContain('Up to EGP 167')
  })

  it('says what went back before', async () => {
    desk.db.complaints = [complaint(1, {}, { entries: [{ type: 'refund', amount_cents: 10_000, complaint_id: 'other' }] })]
    await open(1)
    expect(plain(document.body)).toContain('Up to EGP 167. They got EGP 100 back before.')
    expect(plain(document.body)).not.toContain('what they paid for the order')
  })

  it('shows what a coupon and an offer took off, so the numbers add up', async () => {
    const order = { items_total_cents: 24_200, payment: { cash_due_cents: 18_700, wallet_cents: 3000, coupon_discount_cents: 4000 } }
    desk.db.complaints = [complaint(1, {}, order)]
    await open(1)
    const text = plain(document.body)
    for (const part of ['The customer paidEGP 217', 'Order offer−EGP 10', 'Coupon−EGP 40', 'Delivery feeEGP 15']) expect(text).toContain(part)
  })

  it('keeps the amount when the admin does not reject after all', async () => {
    await open(1)
    await userEvent.type(amount(), '25')
    await press('Reject complaint')
    await screen.findByText('Write an answer of 3 to 1,000 characters.')
    expect(amount().value).toBe('25')
    await say('رجعنالك 25')
    await press('Reject complaint')
    const sheet = await screen.findByRole('dialog', { name: 'Reject this complaint?' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Back' }))
    expect(amount().value).toBe('25')
    expect(plain(button(/^Send answer/))).toBe('Send answer and refund EGP 25')
  })

  it('says why a driver cannot be repaid here once the store confirmed the return', async () => {
    desk.db.complaints = [complaint(2, { kind: 'refund_refused' }, { returned_at: '2026-12-26T12:50:00Z' })]
    await open(2)
    expect(screen.getByText(/^The store confirmed the return, so nothing is repaid here\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Driver’s wallet' }).getAttribute('href')).toContain(`/admin/money/wallets/${uuid(901)}`)
    expect(screen.queryByText('Hasn’t confirmed the return')).toBeNull()
  })

  it('refuses after a question, whatever amount is still there', async () => {
    await open(1)
    await press('Reject complaint')
    await screen.findByText('Write an answer of 3 to 1,000 characters.')
    await say('الأوردر كان كامل')
    await userEvent.type(amount(), '25')
    await press('Reject complaint')
    const sheet = await screen.findByRole('dialog', { name: 'Reject this complaint?' })
    expect(within(sheet).getByText('They see your answer, and no money goes back.')).toBeTruthy()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Reject complaint' }))
    await waitFor(() => expect(answers()).toEqual([{ p_complaint_id: uuid(1), p_accept: false, p_answer: 'الأوردر كان كامل', p_refund_cents: 0, p_charge_store: false }]))
  })

  it('of somebody who was faster is shown', async () => {
    await open(1)
    await say('عندك حق')
    Object.assign(desk.db.complaints[0]!, { status: 'resolved', resolution: 'رد هدى', resolved_at: new Date().toISOString(), by: { full_name: 'Hoda' } })
    await press('Send answer')
    await screen.findByText('This complaint was already answered.')
    await screen.findByText('رد هدى')
    expect(button('Send answer')).toBeNull()
  })

  it('does not repay a driver whom the store paid in the meantime', async () => {
    await open(2)
    await say('كلمنا المحل')
    await userEvent.click(screen.getByRole('switch', { name: /^Repay the driver/ }))
    desk.db.answer = () => refuse('order_changed')
    ;(desk.db.complaints[1]!.order as Record<string, unknown>).returned_at = new Date().toISOString()
    await userEvent.click(button(/^Send answer and repay/)!)
    await waitFor(() => expect(screen.queryByRole('switch', { name: /^Repay the driver/ })).toBeNull())
    expect(words().value).toBe('كلمنا المحل')
    desk.db.answer = null
    await press('Send answer')
    await waitFor(() => expect(answers().at(-1)).toMatchObject({ p_answer: 'كلمنا المحل', p_refund_cents: 0 }))
  })

  it('stays while the window changes, and is not lost without a question', async () => {
    const page = await open(1)
    await say('عندك حق')
    await resize(false)
    await resize(true)
    expect(words().value).toBe('عندك حق')
    await userEvent.click(row('The store didn’t repay'))
    const sheet = await screen.findByRole('dialog', { name: 'Leave without saving?' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Keep editing' }))
    expect(page.path()).toBe(`/admin/complaints/${uuid(1)}`)
    expect(words().value).toBe('عندك حق')
  })

  it('stays when it was not sent', async () => {
    desk.db.answer = () => ({ status: 503, body: {} })
    await open(1)
    await say('عندك حق')
    await press('Send answer')
    await screen.findByText('We couldn’t connect. Check your connection and try again.')
    expect(words().value).toBe('عندك حق')
  })
})

it('shows what was answered, by whom, and what it moved', async () => {
  const given = [{ type: 'refund', amount_cents: 2500, complaint_id: uuid(1) }, { type: 'store_refund', amount_cents: -2500, complaint_id: uuid(1) }]
  desk.db.complaints = [
    complaint(1, { status: 'resolved', resolution: 'عندك حق', resolved_at: '2026-12-26T13:00:00Z', by: { full_name: 'هدى' } }, { entries: given }),
    complaint(3, { kind: 'quality', status: 'rejected', resolution: 'الأوردر كان سليم', resolved_at: '2026-12-25T13:00:00Z' }),
  ]
  await openPage('/admin/complaints?tab=done')
  expect(plain(await findRow('Missing item'))).toContain('Resolved')
  expect(plain(row('Quality'))).toContain('Rejected')
  await userEvent.click(row('Missing item'))
  await screen.findByText('عندك حق')
  const text = plain(document.body)
  for (const part of ['Refunded to the customerEGP 25', 'Taken from the storeEGP 25', 'هدى']) expect(text).toContain(part)
  expect(screen.queryByRole('textbox')).toBeNull()
})

it('says that it did not load, or is not there', async () => {
  desk.db.broken = ['complaints']
  await openPage('/admin/complaints')
  await screen.findByText('We couldn’t load this.')
  cleanup()
  desk.db.broken = []
  await openPage(`/admin/complaints/${uuid(77)}`)
  await screen.findByText('This complaint doesn’t exist.')
})

it('is counted under "More" too', async () => {
  screenSize.isWide = false
  await openPage('/admin/more')
  const link = await within(await screen.findByRole('main')).findByRole('link', { name: /^Complaints ?2 complaints to answer$/ })
  await userEvent.click(link)
  await findRow('Missing item')
})
