import { describe, expect, it } from 'vitest'

import { BELL_KINDS, isNewsOfOrder, notificationLook, notificationPath, notificationText } from './notifications'

const NOW = Date.parse('2027-01-02T12:00:00Z')
/** Without the marks that keep a number in order, and with plain spaces. */
const plain = (text: string) => text.replace(/[\u2066\u2069]/g, '').replaceAll('\u00A0', ' ')

describe('a notification under the bell', () => {
  it('may be of every kind but the offers, and the one for somebody without a bell', () => {
    expect(BELL_KINDS).toHaveLength(36)
    for (const kind of ['order_offer', 'job_offer', 'account_rejected']) expect(BELL_KINDS).not.toContain(kind)
  })

  it('says what the notification of a device says, in the language of the page', () => {
    const told = { kind: 'order_new', details: { number: 1044, price_cents: 25200 } }
    const arabic = notificationText(told, 'ar', NOW)
    expect([arabic.title, arabic.body].map(plain)).toEqual(['أوردر جديد #1044', '252 ج.م. افتحه ورد على العميل.'])
    const english = notificationText(told, 'en', NOW)
    expect([english.title, english.body].map(plain)).toEqual(['New order #1044', 'EGP 252. Open it and answer.'])
  })

  it('opens the same page', () => {
    const about = (kind: string) => ({ kind, subjectId: 'x', details: {} })
    expect(notificationPath(about('order_on_way'), 'customer')).toBe('/orders/x')
    expect(notificationPath(about('order_new'), 'merchant')).toBe('/merchant/orders/x?tab=new')
    expect(notificationPath(about('stuck_driver'), 'admin')).toBe('/admin/orders/x')
    expect(notificationPath({ kind: 'topup_approved', subjectId: '7', details: {} }, 'driver')).toBe('/driver/wallet')
  })

  it('is news that the page of its order shows by itself, unless it answers a complaint', () => {
    expect(isNewsOfOrder({ kind: 'order_on_way', subjectId: 'x' }, 'x')).toBe(true)
    expect(isNewsOfOrder({ kind: 'rx_reply', subjectId: 'x' }, 'x')).toBe(true)
    expect(isNewsOfOrder({ kind: 'job_price', subjectId: 'x' }, 'x')).toBe(true)
    expect(isNewsOfOrder({ kind: 'order_on_way', subjectId: 'y' }, 'x')).toBe(false)
    expect(isNewsOfOrder({ kind: 'complaint_answered', subjectId: 'x' }, 'x')).toBe(false)
    expect(isNewsOfOrder({ kind: 'stuck_driver', subjectId: 'x' }, 'x')).toBe(false)
  })

  // The bell itself is the sign of a kind that nobody thought of.
  it.each(BELL_KINDS)('%s has a sign of its own', (kind) => expect(notificationLook(kind).sign).not.toBe('bell'))

  it('has the color of what happened', () => {
    const toneOf = (kind: string) => notificationLook(kind).tone
    expect(['order_delivered', 'reward', 'topup_approved'].map(toneOf)).toEqual(['good', 'good', 'good'])
    expect(['order_rejected', 'topup_rejected', 'subscription_stopped'].map(toneOf)).toEqual(['bad', 'bad', 'bad'])
    expect(['stuck_time', 'subscription_short'].map(toneOf)).toEqual(['waiting', 'waiting'])
    expect(['order_new', 'rx_quote', 'complaint_answered'].map(toneOf)).toEqual(['plain', 'plain', 'plain'])
  })

  it('still shows something for a kind that is newer than this page', () => {
    expect(notificationLook('a_kind_of_tomorrow')).toEqual({ tone: 'plain', sign: 'bell' })
    expect(notificationText({ kind: 'a_kind_of_tomorrow', details: {} }, 'ar', NOW)).toEqual({ title: 'لفه', body: '' })
    expect(notificationPath({ kind: 'a_kind_of_tomorrow', subjectId: 'x', details: {} }, 'customer')).toBe('/')
  })
})
