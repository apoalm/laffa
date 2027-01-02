import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, changeAccount, createTestOrder, en, endSubscription, enterPassword, enterPhone, fakeUploads, field, fill, follow, LAPTOP, layoutProblems, listen, makePhoto,
  moveTestOrder, open, openStore, PARTNERS, PHONE, placeOf, press, seedAccount, seedAdmin, seedCraftsman, seedCustomer, seedPhoto, signInPartner, WEB,
} from './helpers'

// Craftsmen, from the first word of a guest to the answer to a complaint. Every craftsman of a town reads the requests of
// their trade, so each test has a trade of its own.

const { web, shared, partners } = ar
const { craftsman: craft, admin, reviews } = partners
const PRICE = 10_000

const pounds = (amount: string) => new RegExp(`(^|\\D)${amount}\\sج\\.م`)
const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
/** A name goes around the number, and both have marks that keep them in one piece. */
const numbered = (number: number) => new RegExp(`#${number}`)
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name, exact: true })
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const dialog = (page: Page) => page.getByRole('dialog')
/** A question has the button that asked it behind it, with the same name. */
const answer = (page: Page, name: string | RegExp) => dialog(page).getByRole('button', { name, exact: true }).click()
const dayAhead = (days: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(Date.now() + days * 86_400_000)

/** An admin, and the price of a month, which is the same for every test. Nobody of an earlier try offers the trade any more. */
async function openOffice(phone: string, trade: string) {
  const call = await seedAdmin(phone)
  await call('PATCH', 'platform_settings?id=eq.true', { subscription_cents: PRICE })
  const old = (await call('GET', `craftsman_trades?select=craftsman_id,trade:trades!inner(slug)&trade.slug=eq.${trade}`)) as { craftsman_id: string }[]
  const active = (await call('GET', `profiles?select=id&status=eq.active&deleted_at=is.null&id=in.(${old.map((one) => one.craftsman_id).join()})`)) as { id: string }[]
  for (const { id } of active) await call('POST', 'rpc/set_account_status', { p_profile_id: id, p_status: 'suspended' })
  return call
}

async function signIn(page: Page, phone: string) {
  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
}

async function visitor(browser: Browser, call: Call, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  const uploads = await fakeUploads(page)
  // CI has no bunny.net.
  await page.route('https://media.laffa.test/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="teal" d="M0 0h8v8H0z"/></svg>' }),
  )
  return { page, said: listen(page), uploads }
}

/** A craftsman at their own device, who receives requests. */
async function onShift(browser: Browser, phone: string, viewport = PHONE) {
  const page = await signInPartner(browser, phone, viewport)
  await press(page, craft.shift.start)
  await expect(page.getByRole('switch', { name: craft.shift.switch, exact: true })).toBeChecked()
  return page
}

type When = { on: string; period: 'morning' | 'afternoon' | 'evening' } | null

/** Asks for a craftsman without the site. Now, unless it says when. */
async function request(mine: Call, trade: string, description: string, when: When = null, photos = 0) {
  const [address] = (await mine('GET', 'customer_addresses?select=id')) as { id: string }[]
  const [found] = (await mine('GET', `trades?select=id&slug=eq.${trade}`)) as { id: number }[]
  return (await mine('POST', 'rpc/request_service', {
    p_attempt_id: crypto.randomUUID(), p_trade_id: found!.id, p_description: description, p_address_id: address!.id, p_timing: when ? 'scheduled' : 'now',
    ...(when && { p_on: when.on, p_period: when.period }), p_photos: await Promise.all(Array.from({ length: photos }, () => seedPhoto(mine, 'service_photo'))),
  })) as string
}

const WORK = 'تغيير الخلاط كله ومحبس جديد تحت الحوض، والخامات عليا.'
/** The steps of a craftsman and a customer on the way to a price that both want. */
async function quote(asCraftsman: Call, id: string, cents = 35_000) {
  const seen = async () => ((await asCraftsman('GET', `service_requests?select=quoted_at&id=eq.${id}`)) as { quoted_at: string | null }[])[0]!.quoted_at
  await asCraftsman('POST', 'rpc/quote_service', { p_id: id, p_cents: cents, p_note: WORK, p_quoted_at: await seen() })
  return (await seen())!
}

for (const [device, viewport, other, trade, tradeName, phones] of [
  ['a phone', PHONE, LAPTOP, 'plumber', 'سباك', ['+201100000390', '+201100000391', '+201100000392', '+201100000393']],
  ['a laptop', LAPTOP, PHONE, 'electrician', 'كهربائي', ['+201100000394', '+201100000395', '+201100000396', '+201100000397']],
] as const) {
  test(`a guest asks for a craftsman, and everybody does their part, on ${device}`, async ({ browser }, { retry }) => {
    test.setTimeout(240_000)
    const [boss, first, second, customer] = phones
    // The request of an earlier try may still wait.
    const problem = `العطل ده محتاج ${tradeName} بسرعة، ومش عارفين نقفله خالص${'.'.repeat(retry)}`
    const asAdmin = await openOffice(boss, trade)
    const one = await seedCraftsman({ phone: first, name: 'محمد عبد الرحيم', admin: asAdmin, trades: [trade] })
    const two = await seedCraftsman({ phone: second, name: 'سيد حسن', admin: asAdmin, trades: [trade] })
    const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
    const [fast, slow] = [await onShift(browser, first, viewport), await onShift(browser, second, other)]
    const heard = listen(fast)
    const { page, said, uploads } = await visitor(browser, mine, viewport)
    const next = () => press(page, shared.auth.phone.submit)

    // What a guest wrote is still there after they signed in.
    await open(page, `${WEB}/services`)
    await page.getByRole('radio', { name: tradeName, exact: true }).click()
    await next()
    await field(page, web.services.problem.label).fill(problem)
    await follow(page, web.services.guest.button)
    await enterPhone(page, customer)
    await enterPassword(page)
    await expect(page).toHaveURL(/\/services\?step=2&trade=\d+$/)
    await expect(field(page, web.services.problem.label)).toHaveValue(problem)
    await page.locator('input[type=file]').last().setInputFiles(await makePhoto(page))
    await expect(page.getByText(fill(web.services.photos.count, { count: 1 }), { exact: true })).toBeVisible()
    expect(uploads.map(({ kind }) => kind)).toEqual(['service_photo'])
    await next()
    await page.getByRole('radio', { name: starting(shared.craft.now) }).click()
    await next()
    await expect(page.getByText(web.services.freeVisit, { exact: true })).toBeVisible()
    await press(page, web.services.send)
    await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/)
    await expect(heading(page, web.service.head.pending)).toBeVisible()
    const id = page.url().split('/').at(-1)!
    const [{ number }] = (await mine('GET', `service_requests?select=number&id=eq.${id}`)) as [{ number: number }]

    // Both craftsmen read what it is about, and neither whose it is. The page is not all: the database says nothing either.
    const card = (at: Page) => at.getByRole('article').filter({ hasText: problem })
    for (const [at, { call }] of [[fast, one], [slow, two]] as const) {
      await expect(card(at)).toBeVisible({ timeout: 20_000 })
      await expect(card(at)).toContainText('الحمراء')
      for (const secret of ['منى أحمد', 'شارع الجيش', customer.slice(3)]) await expect(at.getByText(secret)).toHaveCount(0)
      for (const table of ['service_requests', 'service_request_contacts']) expect(await call('GET', `${table}?select=*`), table).toEqual([])
    }

    // The slower one still reads the question when the faster one says yes.
    await card(slow).getByRole('button', { name: craft.offers.accept, exact: true }).click()
    await expect(dialog(slow)).toBeVisible()
    await card(fast).getByRole('button', { name: craft.offers.accept, exact: true }).click()
    // It says so for a few seconds only.
    const told = expect(slow.getByText(shared.errors.request_taken, { exact: true })).toBeVisible({ timeout: 25_000 })
    await answer(fast, craft.offers.askConfirm)
    await expect(heading(fast, numbered(number))).toBeVisible()
    await told
    await expect(card(slow)).toHaveCount(0)
    expect(await two.call('GET', 'service_requests?select=*')).toEqual([])
    for (const text of ['منى أحمد', 'شارع الجيش']) await expect(fast.getByText(text).first()).toBeVisible()
    await expect(fast.locator(`a[href="tel:${customer}"]`).first()).toBeVisible()

    // The customer knows who comes, and can call it off until there is a price.
    await expect(page.getByText(web.service.head.comingNow, { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('محمد عبد الرحيم', { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: web.service.cancel, exact: true })).toBeVisible()
    await press(fast, craft.job.write)
    await field(fast, craft.job.writePrice).fill('3500')
    await field(fast, craft.job.writeWork).fill(WORK)
    await answer(fast, starting(craft.job.send))
    const price = region(page, web.service.quote.title)
    await expect(price).toContainText(pounds('3,500'), { timeout: 20_000 })
    await expect(page.getByRole('button', { name: web.service.cancel, exact: true })).toHaveCount(0)

    // One zero too many.
    await press(fast, craft.job.change)
    await field(fast, craft.job.writePrice).fill('350')
    await answer(fast, starting(craft.job.send))
    await expect(price).toContainText(pounds('350'), { timeout: 20_000 })
    await expect(price).toContainText(pounds('3,500'))
    await expect(price).toContainText(WORK)
    await press(page, web.service.quote.yes)
    await expect(dialog(page)).toContainText(pounds('350'))
    await answer(page, web.service.quote.yesConfirm)
    await expect(page.getByText(web.service.agreed, { exact: true })).toBeVisible()
    // A laptop has it in the list as well.
    await expect(fast.getByText(craft.job.collect, { exact: true }).last()).toBeVisible({ timeout: 20_000 })
    await press(fast, craft.job.finish)
    await answer(fast, craft.job.finishYes)
    await expect(fast.getByText(craft.job.collectNow, { exact: true }).last()).toBeVisible()
    // What the craftsman had to know is gone.
    await expect(fast.getByText('منى أحمد')).toHaveCount(0)
    expect(await one.call('GET', 'service_request_contacts?select=*')).toEqual([])

    await expect(heading(page, web.service.head.completed)).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(pounds('350')).first()).toBeVisible()
    await page.getByRole('radio', { name: fill(web.review.star_few, { count: 5 }), exact: true }).click()
    await field(page, web.review.craftComment).fill('جه في ميعاده وشغله نضيف')
    await press(page, web.review.send)
    await expect(region(page, web.review.thanks)).toContainText('جه في ميعاده وشغله نضيف')
    await open(fast, `${PARTNERS}/craftsman/reviews`)
    await expect(fast.getByText('جه في ميعاده وشغله نضيف', { exact: true })).toBeVisible()
    await press(fast, reviews.reply)
    await field(fast, reviews.yourReply).fill('تسلمي يا فندم، تحت أمرك')
    await answer(fast, reviews.send)
    await expect(fast.getByText('تسلمي يا فندم، تحت أمرك', { exact: true })).toBeVisible()
    await expect(fast.getByRole('button', { name: reviews.reply, exact: true })).toHaveCount(0)

    // Both sides have something to say to Laffa, and neither reads what the other one said.
    await open(page, `${WEB}/orders/${id}`)
    await expect(region(page, web.review.thanks)).toContainText('تسلمي يا فندم، تحت أمرك')
    await follow(page, web.complaint.craftAsk)
    await page.getByRole('radio', { name: web.complaint.overcharged, exact: true }).click()
    await field(page, web.complaint.description).fill('بعد ما خلص طلب 100 زيادة')
    await press(page, web.complaint.send)
    await expect(page.getByText(web.complaint.open, { exact: true })).toBeVisible()
    await open(fast, `${PARTNERS}/craftsman/requests/${id}?tab=done`)
    await press(fast, craft.report.ask)
    await dialog(fast).getByRole('radio', { name: craft.report.not_paid, exact: true }).click()
    await dialog(fast).getByRole('textbox').fill('دفع 200 بس من 350')
    await answer(fast, craft.report.send)
    await expect(fast.getByText('دفع 200 بس من 350', { exact: true })).toBeVisible()
    expect(await one.call('GET', 'complaints?select=description')).toEqual([{ description: 'دفع 200 بس من 350' }])
    expect(await mine('GET', 'complaints?select=description')).toEqual([{ description: 'بعد ما خلص طلب 100 زيادة' }])

    const desk = await signInPartner(browser, boss, viewport)
    for (const [kind, label, text] of [
      ['overcharged', admin.complaints.answerCustomer, 'كلّمنا الصنايعي، والسعر 350 بس'], ['not_paid', admin.complaints.answerCraftsman, 'كلّمنا العميل، وهيدفعلك الباقي'],
    ] as const) {
      const [complaint] = (await asAdmin('GET', `complaints?select=id&service_request_id=eq.${id}&kind=eq.${kind}`)) as { id: string }[]
      await open(desk, `${PARTNERS}/admin/complaints/${complaint!.id}`)
      const main = desk.getByRole('main')
      for (const part of ['منى أحمد', 'محمد عبد الرحيم', WORK]) await expect(main).toContainText(part)
      await expect(main).toContainText(pounds('350'))
      // They paid in cash, so there is no money to give back.
      await expect(main.getByRole('switch')).toHaveCount(0)
      await expect(desk.getByLabel(admin.complaints.refund)).toHaveCount(0)
      await field(desk, label).fill(text)
      await press(desk, admin.complaints.send)
      await expect(desk.getByText(admin.complaints.answered, { exact: true })).toBeVisible()
    }
    await page.reload()
    await expect(page.getByText('كلّمنا الصنايعي، والسعر 350 بس', { exact: true })).toBeVisible()
    await fast.reload()
    await expect(fast.getByText('كلّمنا العميل، وهيدفعلك الباقي', { exact: true })).toBeVisible()

    // An admin still finds everything about it.
    await open(desk, `${PARTNERS}/admin/orders/${id}?tab=done`)
    const all = desk.getByRole('main')
    for (const part of [problem, WORK, 'منى أحمد', 'محمد عبد الرحيم', 'جه في ميعاده وشغله نضيف', 'تسلمي يا فندم، تحت أمرك', admin.craft.cash]) await expect(all).toContainText(part)
    for (const amount of ['3,500', '350']) await expect(all).toContainText(pounds(amount))
    for (const kind of ['overcharged', 'not_paid'] as const) await expect(all.getByRole('link', { name: admin.complaints.kind[kind], exact: true })).toBeVisible()
    // Nothing of it went through a wallet.
    expect(await asAdmin('GET', `wallet_entries?select=id&profile_id=in.(${one.id},${two.id})`)).toEqual([])
    expect(await mine('GET', 'wallet_entries?select=id')).toEqual([])
    expect([...said, ...heard]).toEqual([])
  })
}

test('an admin gives a request to a craftsman, to another one, back to all, and calls it off', async ({ browser }) => {
  test.setTimeout(120_000)
  const [boss, first, second, customer] = ['+201100000398', '+201100000399', '+201100000400', '+201100000401']
  const asAdmin = await openOffice(boss, 'aluminium')
  const one = await seedCraftsman({ phone: first, name: 'محمد عبد الرحيم', admin: asAdmin, trades: ['aluminium'] })
  const two = await seedCraftsman({ phone: second, name: 'سيد حسن', admin: asAdmin, trades: ['aluminium'] })
  const mine = await seedCustomer({ phone: customer, name: 'كريم عادل' })
  const at = await onShift(browser, first)
  await two.call('PATCH', `craftsmen?profile_id=eq.${two.id}`, { is_available: true })
  // The customer called one off when somebody was on the way. What Laffa called off is not theirs.
  for (const isTheirs of [true, false]) {
    const gone = await request(mine, 'aluminium', 'شباك المطبخ مش بيقفل')
    await one.call('POST', 'rpc/claim_service', { p_id: gone })
    if (isTheirs) await mine('POST', 'rpc/cancel_service', { p_id: gone })
    else await asAdmin('POST', 'rpc/admin_cancel_service', { p_id: gone, p_reason: 'الصنايعي مبيردش', p_from_status: 'accepted', p_from_craftsman_id: one.id })
  }
  // The first craftsman is busy now, which is no reason against tomorrow.
  await one.call('POST', 'rpc/claim_service', { p_id: await request(mine, 'aluminium', 'باب البلكونة اتخلع') })
  const id = await request(mine, 'aluminium', 'شباك الأوضة محتاج يتغيّر', { on: dayAhead(1), period: 'afternoon' })

  const desk = await signInPartner(browser, boss, LAPTOP)
  await open(desk, `${PARTNERS}/admin/orders/${id}?tab=active`)
  await expect(desk.getByText(admin.craft.cancelledBefore_one, { exact: true })).toBeVisible()
  await press(desk, admin.craft.assign)
  await expect(dialog(desk)).toContainText(admin.craft.free)
  await expect(dialog(desk)).toContainText(admin.craft.hasNow)
  await dialog(desk).getByRole('radio', { name: 'محمد عبد الرحيم', exact: true }).click()
  await answer(desk, admin.craft.assignConfirm)
  await expect(desk.getByRole('button', { name: admin.craft.move, exact: true })).toBeVisible()
  await expect(at.getByText(starting(craft.assigned))).toBeVisible({ timeout: 20_000 })

  await press(desk, admin.craft.move)
  await expect(dialog(desk).getByRole('radio')).toHaveCount(1)
  await answer(desk, admin.craft.assignConfirm)
  await expect(desk.getByText(fill(admin.craft.event.assigned, { craftsman: '\u2068سيد حسن\u2069' }), { exact: true })).toBeVisible()
  expect(await one.call('GET', `service_requests?select=id&id=eq.${id}`)).toEqual([])
  expect(await two.call('GET', 'service_requests?select=id')).toEqual([{ id }])

  await press(desk, admin.craft.release)
  await answer(desk, admin.craft.release)
  await expect(desk.getByRole('button', { name: admin.craft.assign, exact: true })).toBeVisible()
  expect(await two.call('GET', 'service_requests?select=id')).toEqual([])
  expect(await two.call('GET', 'service_request_offers?select=request_id')).toEqual([{ request_id: id }])

  await press(desk, admin.craft.cancel)
  await dialog(desk).getByRole('radio', { name: admin.craft.reasons.noCraftsman, exact: true }).click()
  await answer(desk, admin.craft.cancel)
  await expect(desk.getByText(admin.craft.cancelled, { exact: true })).toBeVisible()
  await expect(desk.getByRole('main')).toContainText(admin.craft.reasons.noCraftsman)

  // The customer hears that it was Laffa, and not why.
  const { page, said } = await visitor(browser, mine)
  await signIn(page, customer)
  await open(page, `${WEB}/orders/${id}`)
  await expect(page.getByText(web.service.head.cancelledByLaffa, { exact: true })).toBeVisible()
  await expect(page.getByText(admin.craft.reasons.noCraftsman)).toHaveCount(0)
  expect(await mine('GET', 'service_cancel_reasons?select=*')).toEqual([])
  expect(said).toEqual([])
})

test('a subscription ends, stops without money, and goes on with it', async ({ browser }) => {
  test.setTimeout(120_000)
  const [boss, phone] = ['+201100000402', '+201100000403']
  const { subscription } = craft
  const asAdmin = await openOffice(boss, 'painter')
  const painter = await seedCraftsman({ phone, name: 'عمر فتحي', admin: asAdmin, trades: ['painter'] })
  const add = (cents: number) => asAdmin('POST', 'rpc/adjust_wallet', { p_request_id: crypto.randomUUID(), p_profile_id: painter.id, p_amount_cents: cents, p_reason: 'تجربة' })
  await add(4000)
  expect(await endSubscription(phone, 3)).toBe(`The subscription of ${phone} is trial, and ends in 3 days.`)

  const page = await signInPartner(browser, phone)
  await expect(page.getByText(fill(subscription.stopsSoon_few, { count: 3 }), { exact: true })).toBeVisible()
  await expect(page.getByText(pounds('60'))).toBeVisible()
  const desk = await signInPartner(browser, boss, LAPTOP)
  await open(desk, `${PARTNERS}/admin/subscriptions`)
  await desk.getByRole('main').getByRole('link').filter({ hasText: 'عمر فتحي' }).click()
  await expect(desk.getByRole('note')).toContainText(pounds('60'))

  expect(await endSubscription(phone, 0)).toBe(`The subscription of ${phone} is expired.`)
  await page.reload()
  await expect(page.getByText(craft.offers.expired, { exact: true }).first()).toBeVisible()
  // The money that arrives pays for a month by itself.
  await add(10_000)
  expect(await painter.call('GET', 'craftsman_subscriptions?select=status,renews')).toEqual([{ status: 'active', renews: true }])
  await open(page, `${PARTNERS}/craftsman/wallet`)
  await expect(page.locator('[data-balance]')).toContainText(pounds('40'))
  await expect(page.getByText(subscription.running, { exact: true }).first()).toBeVisible()
  await expect(endSubscription(phone, 0)).rejects.toThrow('paid for a month today')
})

const LONG = 'حنفية المطبخ بتنقط على طول ومش بتقفل خالص، والمحبس اللي تحتها مصدّي وبيسرّب مية على الأرض كل ما نفتحها.'

for (const [locale, trade, phones] of [
  ['ar', 'ac-repair', ['+201100000404', '+201100000405', '+201100000406', '+201100000407', '+201100000408', '+201100000409']],
  ['en', 'carpenter', ['+201100000410', '+201100000411', '+201100000412', '+201100000413', '+201100000414', '+201100000415']],
] as const) {
  test(`every page about craftsmen fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(480_000)
    const [boss, busy, free, customer, shop, driver] = phones
    const words = locale === 'ar' ? ar : en
    const texts = words.partners
    const asAdmin = await openOffice(boss, trade)
    const one = await seedCraftsman({ phone: busy, name: 'محمد عبد الرحيم عبد العزيز', admin: asAdmin, trades: [trade, 'appliance-repair'] })
    const two = await seedCraftsman({ phone: free, name: 'سيد حسن', admin: asAdmin, trades: [trade] })
    const mine = await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    for (const { call, id } of [one, two]) await call('PATCH', `craftsmen?profile_id=eq.${id}`, { is_available: true })

    // Each request goes as far as its name says. One craftsman has one of them at a time, so each has its own day.
    let day = 0
    async function make(end: 'accepted' | 'quoted' | 'approved' | 'completed' | 'declined' | 'cancelled') {
      const id = await request(mine, trade, LONG, { on: dayAhead(1 + (day % 5)), period: day++ < 5 ? 'afternoon' : 'evening' }, 2)
      await one.call('POST', 'rpc/claim_service', { p_id: id })
      if (end === 'accepted') return id
      if (end === 'cancelled') {
        await asAdmin('POST', 'rpc/admin_cancel_service', { p_id: id, p_reason: admin.craft.reasons.noAnswer, p_from_status: 'accepted', p_from_craftsman_id: one.id })
        return id
      }
      await quote(one.call, id, 350_000)
      const at = await quote(one.call, id)
      if (end === 'quoted') return id
      await mine('POST', `rpc/${end === 'declined' ? 'decline' : 'approve'}_service_quote`, { p_id: id, p_quoted_at: at })
      if (end === 'completed') await one.call('POST', 'rpc/complete_service', { p_id: id })
      return id
    }
    const rated = await make('completed')
    await mine('POST', 'rpc/review_service', { p_id: rated, p_stars: 5, p_comment: 'جه في ميعاده وشغله نضيف، وساب المكان أحسن ما كان.' })
    await one.call('POST', 'rpc/reply_to_review', { p_id: rated, p_reply: 'تسلم يا فندم، تحت أمرك في أي وقت.' })
    const complain = (call: Call, kind: string, text: string) => call('POST', 'rpc/open_service_complaint', { p_id: rated, p_kind: kind, p_description: text, p_photos: [] }) as Promise<string>
    const answered = await complain(mine, 'overcharged', 'اتفقنا على 350 وبعد ما خلص طلب 100 زيادة.')
    await asAdmin('POST', 'rpc/resolve_complaint', { p_complaint_id: answered, p_accept: true, p_answer: 'كلّمنا الصنايعي، والسعر 350 بس.', p_refund_cents: 0, p_charge_store: false })
    const waiting = await complain(one.call, 'not_paid', 'خلصت الشغل ودفع 200 بس من 350.')
    const done = await make('completed')
    await mine('POST', 'rpc/review_service', { p_id: done, p_stars: 2, p_comment: 'الشغل كويس بس اتأخر نص ساعة.' })
    const fresh = await make('completed')
    const [declined, cancelled] = [await make('declined'), await make('cancelled')]
    const [approved, quoted, accepted] = [await make('approved'), await make('quoted'), await make('accepted')]
    const pending = await request(mine, trade, LONG, null, 3)
    await request(mine, trade, 'الباب بيزيّق', { on: dayAhead(6), period: 'morning' })

    type Pages = Record<string, readonly [path: string, prepare?: (page: Page) => Promise<unknown>]>
    async function shoot(page: Page, site: string, pages: Pages, who: string) {
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        for (const [name, [path, prepare]] of Object.entries(pages)) {
          await open(page, `${site}/${path}`)
          await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
          await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
          await prepare?.(page)
          await page.evaluate(() => document.fonts.ready)
          if (site === WEB) {
            const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
            expect.soft(wider, `${who} ${name} at ${viewport.width}`).toBe(0)
          } else expect.soft(await layoutProblems(page), `${who} ${name} at ${viewport.width}`).toEqual([])
          const file = fileURLToPath(new URL(`./screens/crafts-${locale}-${viewport.width}-${who}-${name}.png`, import.meta.url))
          await page.screenshot({ path: file, fullPage: viewport !== LAPTOP || site === WEB })
        }
      }
    }
    async function visit(phone: string, who: string, pages: Pages) {
      await changeAccount(phone, { locale })
      const page = await signInPartner(browser, phone, LAPTOP)
      const said = listen(page)
      await shoot(page, PARTNERS, pages, who)
      expect(said).toEqual([])
      await page.context().close()
    }
    const asking = (name: string) => async (page: Page) => {
      await press(page, name)
      await expect(dialog(page)).toBeVisible()
    }
    const see = (text: string) => (page: Page) => expect(page.getByText(text, { exact: true }).first()).toBeVisible()

    const { page, said } = await visitor(browser, mine, LAPTOP)
    await changeAccount(customer, { locale })
    await signIn(page, customer)
    const [{ id: tradeId }] = (await mine('GET', `trades?select=id&slug=eq.${trade}`)) as [{ id: number }]
    const { services, service, complaint } = words.web
    await shoot(page, WEB, {
      'ask-1': [`services?trade=${tradeId}`],
      'ask-2': [`services?step=2&trade=${tradeId}`, async (at) => {
        await field(at, services.problem.label).fill(LONG)
        // The next step waits for the words that were just written.
        await expect(field(at, services.problem.label)).toHaveValue(LONG)
      }],
      'ask-3': [`services?step=3&trade=${tradeId}`, async (at) => {
        await at.getByRole('radio', { name: starting(services.time.scheduled) }).click()
        await at.getByRole('radiogroup', { name: services.time.day, exact: true }).getByRole('radio').nth(1).click()
        await at.getByRole('radio', { name: starting(words.shared.craft.period.afternoon) }).click()
      }],
      'ask-4': [`services?step=4&trade=${tradeId}`, see(services.freeVisit)],
      orders: ['orders'],
      pending: [`orders/${pending}`, see(service.head.pending)],
      accepted: [`orders/${accepted}`],
      cancel: [`orders/${accepted}`, asking(service.cancel)],
      quoted: [`orders/${quoted}`, see(service.quote.title)],
      agree: [`orders/${quoted}`, asking(service.quote.yes)],
      approved: [`orders/${approved}`, see(service.agreed)],
      completed: [`orders/${fresh}`, (at) => at.getByRole('radio').nth(3).click()],
      rated: [`orders/${rated}`, see('كلّمنا الصنايعي، والسعر 350 بس.')],
      declined: [`orders/${declined}`, see(service.head.declined)],
      cancelled: [`orders/${cancelled}`, see(service.head.cancelledByLaffa)],
      problem: [`orders/${fresh}/problem`, see(complaint.craftQuality)],
      reviews: [`orders/${rated}/reviews`],
    }, 'customer')
    expect(said).toEqual([])

    const { job, offers } = texts.craftsman
    await visit(free, 'craftsman', {
      offers: ['craftsman/requests?tab=available', see('الباب بيزيّق')],
      take: ['craftsman/requests?tab=available', async (at) => {
        await at.getByRole('button', { name: offers.accept, exact: true }).first().click()
        await expect(dialog(at)).toBeVisible()
      }],
      account: ['craftsman/account'],
    })
    await visit(busy, 'craftsman', {
      mine: ['craftsman/requests?tab=mine'], done: ['craftsman/requests?tab=done'],
      accepted: [`craftsman/requests/${accepted}?tab=mine`, see(job.write)],
      price: [`craftsman/requests/${accepted}?tab=mine`, asking(job.write)],
      cannot: [`craftsman/requests/${accepted}?tab=mine`, asking(job.cant)],
      quoted: [`craftsman/requests/${quoted}?tab=mine`, see(job.waitingTitle)],
      approved: [`craftsman/requests/${approved}?tab=mine`, see(job.collect)],
      finish: [`craftsman/requests/${approved}?tab=mine`, asking(job.finish)],
      completed: [`craftsman/requests/${rated}?tab=done`, see(job.collectNow)],
      report: [`craftsman/requests/${done}?tab=done`, asking(texts.craftsman.report.ask)],
      declined: [`craftsman/requests/${declined}?tab=done`, see(job.declinedTitle)],
      cancelled: [`craftsman/requests/${cancelled}?tab=done`, see(job.cancelledByLaffaTitle)],
      reviews: ['craftsman/reviews', see('الشغل كويس بس اتأخر نص ساعة.')], wallet: ['craftsman/wallet'], topup: ['craftsman/wallet/add'],
    })

    // The store has reviews too, which its page did not show before.
    const { call } = await openStore(shop, `مشويات ومأكولات الحاج عبد العزيز ${locale}`)
    await seedAccount({ phone: driver, name: 'محمود سيد', role: 'driver' })
    const number = await createTestOrder(shop, customer)
    const [order] = (await mine('GET', `orders?select=id&number=eq.${number}`)) as { id: string }[]
    await call('POST', 'rpc/accept_order', { p_order_id: order!.id, p_prep_minutes: 20 })
    for (const step of ['driver_assigned', 'picked_up', 'delivered']) await moveTestOrder(number, step, step === 'driver_assigned' ? driver : undefined)
    await mine('POST', 'rpc/review_order', { p_order_id: order!.id, p_store_stars: 3, p_comment: 'الطعم حلو بس الأكل وصل بارد.' })
    const [merchant] = (await call('GET', `profiles?select=id&phone=eq.${encodeURIComponent(shop)}`)) as { id: string }[]
    await visit(shop, 'merchant', {
      store: ['merchant/store'], reviews: ['merchant/store/reviews', see('الطعم حلو بس الأكل وصل بارد.')], reply: ['merchant/store/reviews', asking(texts.reviews.reply)],
    })

    const about = texts.admin
    await visit(boss, 'admin', {
      requests: ['admin/orders?tab=active'], finished: ['admin/orders?tab=done'],
      pending: [`admin/orders/${pending}?tab=active`, see(about.craft.assign)],
      assign: [`admin/orders/${pending}?tab=active`, async (at) => {
        await press(at, about.craft.assign)
        await expect(dialog(at).getByRole('radio')).toHaveCount(2)
      }],
      accepted: [`admin/orders/${accepted}?tab=active`, see(about.craft.release)],
      quoted: [`admin/orders/${quoted}?tab=active`, see(about.craft.quotedHint)],
      approved: [`admin/orders/${approved}?tab=active`, see(about.craft.finish)],
      cancel: [`admin/orders/${approved}?tab=active`, asking(about.craft.cancel)],
      rated: [`admin/orders/${rated}?tab=done`, see(about.craft.cash)],
      cancelled: [`admin/orders/${cancelled}?tab=done`],
      subscriptions: ['admin/subscriptions?tab=free'],
      subscription: [`admin/subscriptions/${one.id}?tab=free`, see(about.subscriptions.periods)],
      extend: [`admin/subscriptions/${one.id}?tab=free`, asking(about.subscriptions.extend)],
      partner: [`admin/partners/${one.id}?tab=active`, see(about.partners.terms.trades)],
      'partner-reviews': [`admin/partners/${one.id}?tab=active&reviews=true`, see('الشغل كويس بس اتأخر نص ساعة.')],
      hide: [`admin/partners/${one.id}?tab=active&reviews=true`, async (at) => {
        await at.getByRole('button', { name: texts.reviews.hide, exact: true }).first().click()
        await expect(dialog(at)).toBeVisible()
      }],
      'store-reviews': [`admin/partners/${merchant!.id}?tab=active&reviews=true`, see('الطعم حلو بس الأكل وصل بارد.')],
      complaint: [`admin/complaints/${waiting}`, see(about.complaints.noMoney)],
      answered: [`admin/complaints/${answered}?tab=done`],
    })
  })
}

test('a customer turns the price down, and the craftsman is free for the next one', async ({ browser }) => {
  test.slow()
  const [boss, phone, customer, nextCustomer] = ['+201100000690', '+201100000691', '+201100000692', '+201100000693']
  // No other test asks for this trade by name, and the races only count their own requests.
  const trade = 'satellite'
  const one = await seedCraftsman({ phone, name: 'محمد عبد الرحيم', admin: await seedAdmin(boss), trades: [trade] })
  await one.call('PATCH', `craftsmen?profile_id=eq.${one.id}`, { is_available: true })
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const next = await seedCustomer({ phone: nextCustomer, name: 'كريم عادل' })
  const id = await request(mine, trade, 'الدش مبيجيبش إشارة')
  await one.call('POST', 'rpc/claim_service', { p_id: id })
  await quote(one.call, id)

  const craftsman = await signInPartner(browser, phone, LAPTOP)
  await open(craftsman, `${PARTNERS}/craftsman/requests/${id}?tab=mine`)
  await expect(craftsman.getByText(craft.job.waitingTitle, { exact: true }).first()).toBeVisible()
  const { page, said } = await visitor(browser, mine)
  await signIn(page, customer)
  await open(page, `${WEB}/orders/${id}`)
  await press(page, web.service.quote.no)
  await expect(dialog(page)).toContainText(web.service.quote.noBody)
  await answer(page, web.service.quote.noConfirm)
  await expect(heading(page, web.service.head.declined)).toBeVisible()

  await expect(craftsman.getByText(craft.job.declinedTitle, { exact: true }).first()).toBeVisible({ timeout: 20_000 })
  await expect(craftsman.getByText('منى أحمد')).toHaveCount(0)
  expect(await one.call('GET', 'service_request_contacts?select=*')).toEqual([])
  // Two requests for now would be refused.
  const after = await request(next, trade, 'الريموت مش شغال')
  await one.call('POST', 'rpc/claim_service', { p_id: after })
  expect(await next('GET', `service_requests?select=status&id=eq.${after}`)).toEqual([{ status: 'accepted' }])
  expect(said).toEqual([])
})
