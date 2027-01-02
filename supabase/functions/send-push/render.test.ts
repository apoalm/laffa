import { describe, expect, it } from 'vitest'

import { formatPrice } from '../../../packages/shared/src/money'
import sharedAr from '../../../packages/shared/src/i18n/ar.json'
import sharedEn from '../../../packages/shared/src/i18n/en.json'
import ar from './ar.json'
import en from './en.json'
import { price, type PushDetails, render } from './render.ts'

// Friday in Cairo.
const NOW = Date.parse('2027-01-01T12:00:00Z')
const all: PushDetails = {
  number: 1044, price_cents: 1500, count: 20, store: 'مشويات التجربة', store_en: 'Tagreba Grills', zone_ar: 'الحمراء', zone_en: 'El Hamra',
  trade_ar: 'سباك', trade_en: 'Plumber', timing: 'now', on: null, period: null,
}
/** Without the marks that keep a number in order, and with plain spaces. */
const plain = (text: string) => text.replace(/[\u2066\u2069]/g, '').replaceAll('\u00A0', ' ')
const say = (kind: string, locale: 'ar' | 'en', more: PushDetails = {}) => {
  const { title, body } = render({ kind, locale, details: { ...all, ...more } }, NOW)
  return plain(`${title} / ${body}`)
}

// docs/superpowers/plans/2027-01-01-phase-10-texts.md
const TEXTS: [kind: string, ar: string, en: string, more?: PushDetails][] = [
  ['order_new', 'أوردر جديد #1044 / 252 ج.م. افتحه ورد على العميل.', 'New order #1044 / EGP 252. Open it and answer.', { price_cents: 25200 }],
  ['rx_new', 'روشتة جديدة #1044 / افتحها وابعت عرض السعر.', 'New prescription #1044 / Open it and send a price.'],
  ['rx_message', 'رسالة جديدة في طلب #1044 / العميل مستني ردك.', 'New message on request #1044 / The customer is waiting for you.'],
  ['rx_accepted', 'العميل وافق على عرضك #1044 / ابدأ التجهيز.', 'The customer accepted your price #1044 / Start preparing it.'],
  ['order_called_off', 'لفه لغت أوردر #1044 / متجهزهوش. السبب جوه الأوردر.', 'Laffa cancelled order #1044 / Don’t prepare it. The reason is in the order.'],
  ['order_offer', 'أوردر متاح / مشويات التجربة، لـ الحمراء. هتكسب 15 ج.م.', 'Order available / Tagreba Grills, to El Hamra. You earn EGP 15.'],
  ['order_given', 'لفه سندتلك أوردر #1044 / مشويات التجربة، لـ الحمراء.', 'Laffa gave you order #1044 / Tagreba Grills, to El Hamra.'],
  ['order_gone', 'أوردر #1044 مبقاش معاك / متروحش للمحل.', 'Order #1044 is no longer yours / Don’t go to the store.'],
  ['job_offer', 'طلب سباك جديد / الحمراء، دلوقتي.', 'New request: Plumber / El Hamra, now.'],
  ['job_given', 'لفه سندتلك طلب #1044 / سباك، الحمراء، دلوقتي.', 'Laffa gave you request #1044 / Plumber, El Hamra, now.'],
  ['price_agreed', 'العميل وافق على السعر / طلب #1044. ابدأ الشغل.', 'The customer agreed to the price / Request #1044. You can start.'],
  ['price_declined', 'العميل رفض السعر / طلب #1044 اتقفل.', 'The customer declined the price / Request #1044 is closed.'],
  ['job_gone', 'طلب #1044 مبقاش معاك / متروحش للعميل.', 'Request #1044 is no longer yours / Don’t go to the customer.'],
  ['subscription_ending', 'اشتراكك هيتجدد بعد 3 أيام / هيتخصم 100 ج.م من محفظتك.', 'Your subscription renews in 3 days / EGP 100 will be taken from your wallet.', { count: 3, price_cents: 10000 }],
  ['subscription_short', 'اشتراكك هيقف بعد 3 أيام / بعدها الطلبات مش هتوصلك. افتح محفظتك.', 'Your subscription stops in 3 days / After that, no requests reach you. Open your wallet.', { count: 3 }],
  ['subscription_stopped', 'اشتراكك وقف / الطلبات مش بتوصلك. اشحن محفظتك عشان يرجع.', 'Your subscription has stopped / No requests reach you. Add money to start it again.'],
  ['order_accepted', 'المحل قبل طلبك #1044 / جاهز خلال 20 دقيقة تقريبًا.', 'The store accepted order #1044 / Ready in about 20 minutes.'],
  ['order_rejected', 'المحل اعتذر عن طلب #1044 / تقدر تطلب من محل تاني.', 'The store couldn’t take order #1044 / You can order from another store.'],
  ['order_on_way', 'طلبك #1044 في الطريق / المندوب استلمه وجايلك.', 'Order #1044 is on the way / The courier picked it up.'],
  ['order_delivered', 'طلبك #1044 وصل / قيّمه وقولنا كان عامل إيه.', 'Order #1044 was delivered / Rate it, and tell us how it was.'],
  ['order_failed', 'طلبك #1044 متسلمش / افتحه وشوف اللي حصل.', 'Order #1044 wasn’t delivered / Open it to see what happened.'],
  ['order_cancelled', 'لفه لغت طلبك #1044 / كلّم خدمة العملاء لو محتاج تعرف السبب.', 'Laffa cancelled order #1044 / Contact support to find out why.'],
  ['rx_quote', 'عرض السعر وصل / الصيدلية ردت على طلب #1044. شوفه قبل ما مدته تخلص.', 'Your price is here / The pharmacy answered order #1044. See it before it expires.'],
  ['rx_reply', 'رسالة من الصيدلية / طلب #1044. افتحه وشوف الرد.', 'Message from the pharmacy / Order #1044. Open it to read.'],
  ['rx_rejected', 'الصيدلية اعتذرت عن طلب #1044 / تقدر تبعته لصيدلية تانية.', 'The pharmacy couldn’t take order #1044 / You can send it to another one.'],
  ['job_accepted', 'صنايعي قبل طلبك #1044 / هيتصل بيك قبل ما ييجي.', 'A craftsman accepted request #1044 / They’ll call you before they come.'],
  ['job_price', 'الصنايعي كتب السعر / طلب #1044. شوفه ووافق عشان يبدأ.', 'The craftsman sent a price / Request #1044. See it and agree, so they can start.'],
  ['job_again', 'بندوّر على صنايعي تاني / اللي قبل طلب #1044 مش هيقدر ييجي.', 'Finding another craftsman / The one who accepted request #1044 can’t come.'],
  ['job_cancelled', 'لفه لغت طلب #1044 / مش هتدفع حاجة.', 'Laffa cancelled request #1044 / You pay nothing.'],
  ['reward', 'نزلك 100 ج.م في محفظتك / مكافأة من لفه. استخدمها في طلبك الجاي.', 'EGP 100 is in your wallet / A reward from Laffa. Use it on your next order.', { price_cents: 10000 }],
  ['complaint_answered', 'لفه ردت على شكوتك / طلب #1044. افتح واقرا الرد.', 'Laffa answered your complaint / Order #1044. Open it to read.'],
  ['topup_approved', 'شحنتك اتقبلت / 200 ج.م بقت في محفظتك.', 'Your money was added / EGP 200 is in your wallet.', { price_cents: 20000 }],
  ['topup_rejected', 'شحنتك متقبلتش / افتح المحفظة وشوف السبب.', 'Your transfer wasn’t accepted / Open your wallet to see why.'],
  ['account_approved', 'حسابك اتوافق عليه / افتح لفه وابدأ الشغل.', 'Your account is approved / Open Laffa and start working.'],
  ['account_rejected', 'طلب الانضمام محتاج تعديل / افتحه وشوف السبب.', 'Your application needs a change / Open it to see why.'],
  ['stuck_answer', 'طلب #1044 محتاج تدخل / المحل مردش من 12 دقيقة.', 'Order #1044 needs you / The store hasn’t answered for 12 minutes.', { count: 12 }],
  ['stuck_driver', 'أوردر #1044 محتاج تدخل / مفيش مندوب قبله من 12 دقيقة.', 'Order #1044 needs you / No driver took it for 12 minutes.', { count: 12 }],
  ['stuck_craftsman', 'طلب #1044 محتاج تدخل / مفيش صنايعي قبله من 30 دقيقة.', 'Request #1044 needs you / No craftsman took it for 30 minutes.', { count: 30 }],
  ['stuck_time', 'طلب #1044 محتاج تدخل / الميعاد عدّى ومحدش قبله.', 'Request #1044 needs you / Its time has passed, and nobody took it.'],
]

describe('render', () => {
  it.each(TEXTS)('%s', (kind, arabic, english, more) => {
    expect(say(kind, 'ar', more)).toBe(arabic)
    expect(say(kind, 'en', more)).toBe(english)
  })

  it('has a text in both languages for every kind of the database, and no other', async () => {
    const { readFileSync } = await import('node:fs')
    const migration = readFileSync(new URL('../../migrations/20270101100000_push.sql', import.meta.url), 'utf8')
    const kinds = [.../create type private\.push_kind as enum \(([^;]+)\);/.exec(migration)![1]!.matchAll(/'(\w+)'/g)].map(([, kind]) => kind!).sort()
    expect(kinds).toHaveLength(39)
    expect(TEXTS.map(([kind]) => kind).sort()).toEqual(kinds)
    expect(Object.keys(ar.kinds).sort()).toEqual(kinds)
    expect(Object.keys(en.kinds).sort()).toEqual(kinds)
  })

  it.each([
    [1, 'جاهز خلال دقيقة تقريبًا.', 'Ready in about 1 minute.'], [2, 'جاهز خلال دقيقتين تقريبًا.', 'Ready in about 2 minutes.'],
    [5, 'جاهز خلال 5 دقايق تقريبًا.', 'Ready in about 5 minutes.'], [11, 'جاهز خلال 11 دقيقة تقريبًا.', 'Ready in about 11 minutes.'],
    [100, 'جاهز خلال 100 دقيقة تقريبًا.', 'Ready in about 100 minutes.'],
  ])('counts %i as people do', (count, arabic, english) => {
    expect(say('order_accepted', 'ar', { count })).toContain(arabic)
    expect(say('order_accepted', 'en', { count })).toContain(english)
  })

  it.each([
    ['2027-01-01', 'evening', 'الحمراء، النهارده بالليل، من 5 لـ 10.', 'El Hamra, today in the evening, 5–10.'],
    ['2027-01-02', 'morning', 'الحمراء، بكرة الصبح، من 9 لـ 12.', 'El Hamra, tomorrow in the morning, 9–12.'],
    ['2027-01-04', 'afternoon', 'الحمراء، الاتنين الضهر، من 12 لـ 5.', 'El Hamra, Monday in the afternoon, 12–5.'],
  ] as const)('says when a craftsman is needed: %s %s', (on, period, arabic, english) => {
    expect(say('job_offer', 'ar', { timing: 'scheduled', on, period })).toContain(arabic)
    expect(say('job_offer', 'en', { timing: 'scheduled', on, period })).toContain(english)
  })

  it('counts the days as Cairo does, where a day starts while it is still yesterday in UTC', () => {
    const text = (on: string) => render({ kind: 'job_offer', locale: 'en', details: { ...all, timing: 'scheduled', on, period: 'morning' } }, Date.parse('2027-01-01T23:00:00Z')).body
    expect(text('2027-01-02')).toContain('today')
    expect(text('2027-01-03')).toContain('tomorrow')
  })

  it('takes the words for days and hours from the sites', () => {
    for (const [own, shared] of [[ar, sharedAr], [en, sharedEn]] as const) {
      expect(own.when.day).toEqual(shared.craft.day)
      expect(own.when.words).toEqual(shared.craft.words)
    }
  })

  it('keeps the name of a store that has no English one', () => {
    expect(say('order_offer', 'en', { store_en: null })).toContain('مشويات التجربة, to El Hamra.')
  })

  it('keeps the # of a number at its front in an Arabic line', () => {
    expect(render({ kind: 'order_new', locale: 'ar', details: all }, NOW).title).toBe('أوردر جديد \u2066#1044\u2069')
  })

  it('says something without values, and shows no holes', () => {
    for (const locale of ['ar', 'en'] as const) for (const [kind] of TEXTS) expect(Object.values(render({ kind, locale, details: {} }, NOW)).join(' ')).not.toMatch(/[{}]|undefined|null|NaN/)
  })

  it('writes a price as the sites do', () => {
    for (const locale of ['ar', 'en'] as const) for (const cents of [0, 25, 1500, 3375, 123456700]) expect(price(cents, locale)).toBe(formatPrice(cents, locale))
  })
})
