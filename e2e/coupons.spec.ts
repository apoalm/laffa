import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, changeAccount, chooseFrom, en, enterPassword, enterPhone, field, fill, follow, LAPTOP, layoutProblems, listen, open, openStore, PARTNERS, PHONE,
  placeOf, press, seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// What Laffa takes off an order: the admin gives a coupon and a gift, and the driver does not lose by it.

const { web, partners } = ar
const { driver: driving, admin, merchant } = partners
/** An amount, whatever keeps it on one line. */
const pounds = (amount: number) => new RegExp(`(^|\\D)${amount}\\sج\\.م`)
const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
const placeButton = (page: Page) => page.getByRole('button', { name: starting(web.cart.place) })
const profileId = async (call: Call, phone: string) =>
  ((await call('GET', `profiles?phone=eq.${encodeURIComponent(phone)}&select=id`)) as { id: string }[])[0]!.id
const give = (asAdmin: Call, id: string, cents: number) =>
  asAdmin('POST', 'rpc/adjust_wallet', { p_request_id: crypto.randomUUID(), p_profile_id: id, p_amount_cents: cents, p_reason: 'هدية الافتتاح' })

async function visitCustomer(browser: Browser, call: Call, phone: string, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  const said = listen(page)
  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  return { page, said }
}

test('a coupon and a gift pay a part of an order, and Laffa pays the driver', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, phone, boss] = ['+201100000330', '+201100000331', '+201100000332', '+201100000333']
  // What an earlier try left behind stays in the database.
  const code = `RIHLA${test.info().retry}`
  const banner = `خصم الرحلة ${test.info().retry}`
  const store = 'مشويات الخصم'
  const { call, storeId } = await openStore(merchantPhone, store)
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const asAdmin = await seedAdmin(boss)
  const asDriver = await seedDriver({ phone, name: 'محمود سيد', admin: asAdmin })
  await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
  await give(asAdmin, await profileId(mine, customer), 3000)

  // The admin makes a coupon, and a banner that opens it.
  const adminPage = await signInPartner(browser, boss, LAPTOP)
  await open(adminPage, `${PARTNERS}/admin/coupons/new`)
  await field(adminPage, admin.coupons.code).fill(code.toLowerCase())
  await field(adminPage, admin.coupons.value).fill('20')
  await field(adminPage, admin.coupons.perCustomer).fill('1')
  await press(adminPage, ar.shared.common.save)
  await expect(adminPage).toHaveURL(/\/admin\/coupons\/\d+$/)
  await open(adminPage, `${PARTNERS}/admin/banners/new`)
  await field(adminPage, admin.banners.titleField).fill(banner)
  await adminPage.getByRole('tab', { name: admin.banners.english, exact: true }).click()
  await field(adminPage, admin.banners.titleField).fill('A coupon')
  await adminPage.getByRole('radio', { name: 'soup', exact: true }).click()
  await adminPage.getByRole('radio', { name: admin.banners.opensCoupon, exact: true }).click()
  await chooseFrom(adminPage, admin.banners.coupon, code)
  await press(adminPage, ar.shared.common.save)
  await expect(adminPage).toHaveURL(/\/admin\/banners\/\d+$/)

  // The customer takes the coupon before there is a cart.
  const { page, said } = await visitCustomer(browser, call, customer)
  await open(page, WEB)
  await page.getByRole('button', { name: new RegExp(banner) }).click()
  await expect(page.getByRole('dialog')).toContainText(code)
  await press(page, web.coupon.sheet.use)
  const addKofta = async () => {
    await open(page, `${WEB}/stores/${storeId}`)
    await press(page, fill(web.item.addNamed, { name: 'كفتة مشوية' }))
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: 'صغير' }).click()
    await sheet.getByRole('button', { name: starting(web.item.addPrice) }).click()
    await expect(sheet).toHaveCount(0)
    await open(page, `${WEB}/cart`)
  }
  await addKofta()
  // 120 less a fifth, and 15 for the delivery.
  await expect(placeButton(page)).toContainText(pounds(111))
  await page.getByRole('switch', { name: starting(web.cart.useWallet) }).click()
  await expect(placeButton(page)).toContainText(pounds(81))
  await placeButton(page).click()
  await expect(title(page, web.order.sentTitle)).toBeVisible()
  await expect(page.getByText(starting(web.order.payLine))).toContainText(pounds(81))

  // It is called off, and both come back.
  await follow(page, web.order.track)
  await press(page, web.order.cancel)
  await press(page, web.order.cancelYes)
  await expect(page.getByText(web.order.returned.both, { exact: true })).toBeVisible()
  await open(page, `${WEB}/account/wallet`)
  await expect(page.locator('[data-balance]')).toContainText(pounds(30))
  await expect(page.locator('[data-entry]')).toHaveCount(3)

  // So they order again. The coupon is typed this time.
  await addKofta()
  await expect(placeButton(page)).toContainText(pounds(135))
  await field(page, web.coupon.title).fill(code.toLowerCase())
  await press(page, web.coupon.apply)
  await page.getByRole('switch', { name: starting(web.cart.useWallet) }).click()
  await expect(placeButton(page)).toContainText(pounds(81))
  await placeButton(page).click()
  await expect(title(page, web.order.sentTitle)).toBeVisible()
  const [order] = (await call('GET', 'orders?select=id,number&status=eq.pending')) as { id: string; number: number }[]

  // The store reads what it always does.
  const storePage = await signInPartner(browser, merchantPhone, LAPTOP)
  await open(storePage, `${PARTNERS}/merchant/orders/${order!.id}`)
  await expect(storePage.getByRole('main')).toContainText(pounds(120))
  await expect(storePage.getByRole('main')).not.toContainText(pounds(81))
  await expect(storePage.getByText(/كوبون|محفظة العميل|رصيد/)).toHaveCount(0)
  for (const table of ['order_payments', 'coupon_redemptions']) expect(await call('GET', `${table}?select=*`), table).toEqual([])
  await press(storePage, merchant.orders.accept)
  await press(storePage, merchant.orders.acceptConfirm)
  await expect.poll(async () => call('GET', `orders?id=eq.${order!.id}&select=status`)).toEqual([{ status: 'accepted' }])

  // The driver pays 120 and collects 81. Laffa adds the rest, and the delivery stays theirs.
  const bike = await signInPartner(browser, phone)
  const offer = bike.getByRole('article', { name: store, exact: true })
  await expect(offer).toContainText(pounds(81))
  await expect(offer.getByText(starting(driving.offers.laffaAdds))).toContainText(pounds(54))
  await offer.getByRole('button', { name: driving.offers.accept, exact: true }).click()
  await press(bike, driving.offers.askConfirm)
  await press(bike, driving.orders.pickUp)
  await press(bike, driving.orders.pickUpConfirm)
  await expect(bike.locator('[data-pay]')).toContainText(pounds(81))
  await expect(bike.getByText(/كوبون|رصيد العميل/)).toHaveCount(0)
  await press(bike, driving.orders.deliver)
  await press(bike, driving.orders.deliverConfirm)
  await expect.poll(async () => asDriver('GET', 'wallet_balances?select=balance_cents')).toEqual([{ balance_cents: 5400 }])
  await open(bike, `${PARTNERS}/driver/wallet`)
  await expect(bike.locator('[data-balance]')).toContainText(pounds(54))

  // The admin reads what the coupon cost, and it cannot be used twice.
  await open(adminPage, `${PARTNERS}/admin/coupons`)
  await adminPage.getByRole('main').getByRole('link').filter({ hasText: code }).click()
  await expect(adminPage.locator('dl').first()).toContainText(pounds(24))
  await addKofta()
  await field(page, web.coupon.title).fill(code)
  await press(page, web.coupon.apply)
  await expect(page.getByText(web.coupon.problem.used, { exact: true })).toBeVisible()
  await expect(placeButton(page)).toContainText(pounds(135))
  expect(said).toEqual([])
})

for (const [locale, merchantPhone, customer, driverPhone, boss] of [
  ['ar', '+201100000334', '+201100000335', '+201100000336', '+201100000337'],
  ['en', '+201100000338', '+201100000339', '+201100000340', '+201100000341'],
] as const) {
  test(`every page with a discount fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(300_000)
    const words = locale === 'ar' ? ar : en
    const code = `SCREENS${locale.toUpperCase()}${test.info().retry}`
    const banner = `${locale} ${test.info().retry}`
    const { call, storeId, kofta } = await openStore(merchantPhone, `مشويات ومأكولات الحاج عبد العزيز ${locale}`)
    const mine = await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    const asAdmin = await seedAdmin(boss)
    const asDriver = await seedDriver({ phone: driverPhone, name: 'محمود سيد عبد الحميد', admin: asAdmin })
    await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
    const customerId = await profileId(mine, customer)
    const from = '2020-01-01T00:00:00Z'
    const [coupon] = (await asAdmin('POST', 'coupons', {
      code, discount_type: 'percent', percent: 20, max_discount_cents: 4000, min_order_cents: 10_000, starts_at: from, ends_at: '2099-12-31T22:00:00Z',
      max_uses: 100, max_uses_per_customer: 50,
    })) as { id: number }[]
    const [slide] = (await asAdmin('POST', 'banners', {
      title_ar: `خصم 20% على طلبك ${banner}`, title_en: `20% off your order ${banner}`, subtitle_ar: `بكود ${code}`, subtitle_en: `With the code ${code}`,
      badge_ar: 'كوبون', badge_en: 'Coupon', button_ar: 'استخدمه', button_en: 'Use it', color: 'orange', icon: 'soup', target: 'coupon', coupon_id: coupon!.id,
      starts_at: from,
    })) as { id: number }[]

    // An order as the customer sends it, with the balance that is there by then.
    const [address] = (await mine('GET', 'customer_addresses?select=id,zone_id')) as { id: string; zone_id: number }[]
    const small = ((await call('GET', `product_options?select=id,price_cents&store_id=eq.${storeId}&name=eq.${encodeURIComponent('صغير')}`)) as { id: string }[])[0]!.id
    const items = [{ product_id: kofta, option_ids: [small], pieces: 1 }]
    async function order(gift: number, status: 'cancelled' | 'accepted' | 'picked_up' | 'delivered') {
      if (gift > 0) await give(asAdmin, customerId, gift)
      const wish = { p_store_id: storeId, p_items: items, p_coupon_code: code }
      const quote = (await mine('POST', 'rpc/quote_order', { ...wish, p_zone_id: address!.zone_id, p_use_wallet: true })) as {
        cash_due_cents: number
        wallet_cents: number
      }
      const id = (await mine('POST', 'rpc/place_order', {
        ...wish, p_request_id: crypto.randomUUID(), p_address_id: address!.id, p_note: null, p_total_cents: quote.cash_due_cents,
        p_wallet_cents: quote.wallet_cents,
      })) as string
      if (status === 'cancelled') await mine('POST', 'rpc/cancel_order', { p_order_id: id })
      else await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
      if (status === 'picked_up' || status === 'delivered') for (const step of ['claim_order', 'mark_picked_up']) await asDriver('POST', `rpc/${step}`, { p_order_id: id })
      if (status === 'delivered') await asDriver('POST', 'rpc/mark_delivered', { p_order_id: id })
      return id
    }
    const delivered = await order(3000, 'delivered')
    const free = await order(11_100, 'picked_up')
    const cancelled = await order(3000, 'cancelled')
    const offered = await order(0, 'accepted')
    await give(asAdmin, customerId, 3000)

    const sizes = [{ width: 360, height: 740 }, PHONE, LAPTOP]
    async function shoot(page: Page, name: string, url: string, prepare?: () => Promise<unknown>) {
      const isShop = url.startsWith(WEB)
      for (const viewport of sizes) {
        await page.setViewportSize(viewport)
        await open(page, url)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
        await prepare?.()
        await page.evaluate(() => document.fonts.ready)
        // Only a dashboard keeps its page still and scrolls inside.
        const problems = (await layoutProblems(page)).filter((one) => !isShop || !one.startsWith('the whole page scrolls'))
        expect.soft(problems, `${name} at ${viewport.width}`).toEqual([])
        if (viewport.width !== 360 || locale === 'en') {
          await page.screenshot({ path: fileURLToPath(new URL(`./screens/coupon-${locale}-${viewport.width}-${name}.png`, import.meta.url)), fullPage: isShop || viewport !== LAPTOP })
        }
      }
    }

    // The customer
    await changeAccount(customer, { locale })
    const { page, said } = await visitCustomer(browser, call, customer, LAPTOP)
    const applied = page.getByRole('button', { name: words.web.coupon.remove, exact: true })
    const type = async (text: string) => {
      await field(page, words.web.coupon.title).fill(text)
      await press(page, words.web.coupon.apply)
    }
    await shoot(page, 'banner', WEB, async () => {
      await page.getByRole('button', { name: new RegExp(banner) }).click()
      await expect(page.getByRole('dialog')).toContainText(code)
    })
    await shoot(page, 'wallet', `${WEB}/account/wallet`, () => expect(page.locator('[data-entry]').first()).toBeVisible())
    await shoot(page, 'account', `${WEB}/account`)
    await shoot(page, 'order-returned', `${WEB}/orders/${cancelled}`, () => expect(page.getByText(words.web.order.returned.both, { exact: true })).toBeVisible())
    await shoot(page, 'order-free', `${WEB}/orders/${free}`, () => expect(page.getByText(words.web.order.payNothing, { exact: true })).toBeVisible())
    await open(page, `${WEB}/stores/${storeId}`)
    await press(page, fill(words.web.item.addNamed, { name: 'كفتة مشوية' }))
    await page.getByRole('dialog').getByRole('radio', { name: 'صغير' }).click()
    await page.getByRole('dialog').getByRole('button', { name: starting(words.web.item.addPrice) }).click()
    await open(page, `${WEB}/cart`)
    await type('WRONGCODE')
    await shoot(page, 'cart-wrong', `${WEB}/cart`, () => expect(page.getByText(words.web.coupon.problem.not_found, { exact: true })).toBeVisible())
    await type(code)
    await page.getByRole('switch').click()
    await shoot(page, 'cart', `${WEB}/cart`, () => expect(applied).toBeVisible())
    await give(asAdmin, customerId, 20_000)
    await shoot(page, 'cart-free', `${WEB}/cart`, () => expect(page.getByText(words.web.cart.nothingToPay, { exact: true })).toBeVisible())
    expect(said).toEqual([])

    // The driver
    await changeAccount(driverPhone, { locale })
    const bike = await signInPartner(browser, driverPhone, LAPTOP)
    const { offers, orders } = words.partners.driver
    await shoot(bike, 'driver-offer', `${PARTNERS}/driver/orders?tab=offers`, () => expect(bike.getByText(starting(offers.laffaAdds)).first()).toBeVisible())
    await shoot(bike, 'driver-free', `${PARTNERS}/driver/orders/${free}`, () => expect(bike.locator('[data-pay]')).toContainText(orders.collectNone))
    await shoot(bike, 'driver-done', `${PARTNERS}/driver/orders/${delivered}?tab=done`, () => expect(bike.getByText(orders.laffaAdded, { exact: true })).toBeVisible())

    // The admin
    await changeAccount(boss, { locale })
    const adminPage = await signInPartner(browser, boss, LAPTOP)
    for (const [name, path] of Object.entries({
      coupons: 'coupons', coupon: `coupons/${coupon!.id}`, 'coupon-new': 'coupons/new', 'admin-banner': `banners/${slide!.id}`, 'admin-order': `orders/${offered}`, more: 'more',
    })) await shoot(adminPage, name, `${PARTNERS}/admin/${path}`)
  })
}

test('a store turns down an order that a coupon and a gift paid for, and the customer has both again', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, boss] = ['+201100000666', '+201100000667', '+201100000668']
  const code = `REFUSED${test.info().retry}`
  const { call, storeId, kofta } = await openStore(merchantPhone, 'مشويات الاعتذار')
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const asAdmin = await seedAdmin(boss)
  await give(asAdmin, await profileId(mine, customer), 3000)
  await asAdmin('POST', 'coupons', {
    code, discount_type: 'percent', percent: 20, max_discount_cents: 4000, min_order_cents: 1000, starts_at: '2020-01-01T00:00:00Z', ends_at: '2099-12-31T22:00:00Z', max_uses: 1, max_uses_per_customer: 1,
  })
  const [address] = (await mine('GET', 'customer_addresses?select=id,zone_id')) as { id: string; zone_id: number }[]
  const [small] = (await call('GET', `product_options?select=id&store_id=eq.${storeId}&name=eq.${encodeURIComponent('صغير')}`)) as { id: string }[]
  const wish = { p_store_id: storeId, p_items: [{ product_id: kofta, option_ids: [small!.id], pieces: 1 }], p_coupon_code: code }
  const quote = async () =>
    (await mine('POST', 'rpc/quote_order', { ...wish, p_zone_id: address!.zone_id, p_use_wallet: true })) as { cash_due_cents: number; wallet_cents: number; coupon: { problem: string | null } }
  const before = await quote()
  expect(before).toMatchObject({ wallet_cents: 3000, coupon: { problem: null } })
  const id = (await mine('POST', 'rpc/place_order', {
    ...wish, p_request_id: crypto.randomUUID(), p_address_id: address!.id, p_note: null, p_total_cents: before.cash_due_cents, p_wallet_cents: before.wallet_cents,
  })) as string
  expect(await quote()).toMatchObject({ wallet_cents: 0 })

  const { page, said } = await visitCustomer(browser, call, customer)
  await open(page, `${WEB}/orders/${id}`)
  await expect(page.getByRole('heading', { level: 2, name: web.order.head.pending, exact: true })).toBeVisible()
  const store = await signInPartner(browser, merchantPhone, LAPTOP)
  await open(store, `${PARTNERS}/merchant/orders/${id}?tab=new`)
  await press(store, ar.partners.merchant.orders.reject)
  await store.getByRole('radio', { name: ar.partners.merchant.orders.reasons.busy, exact: true }).click()
  await press(store, ar.partners.merchant.orders.rejectConfirm)

  await expect(page.getByRole('heading', { level: 2, name: web.order.head.rejected, exact: true })).toBeVisible()
  await expect(page.getByText(ar.partners.merchant.orders.reasons.busy)).toBeVisible()
  await expect(page.getByText(web.order.returned.both, { exact: true })).toBeVisible()
  // The same as before the order, to the last piaster, and the coupon may be used once more.
  expect(await quote()).toEqual(before)
  expect(said).toEqual([])
})
