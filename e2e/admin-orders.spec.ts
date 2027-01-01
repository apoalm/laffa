import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, changeAccount, createTestOrder, en, enterPassword, enterPhone, fill, LAPTOP, layoutProblems, listen, NARROW, open, openStore, PARTNERS, PHONE, press,
  seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// Orders and drivers of other files are in the same town, so each order is found by its number, and each driver has a name of their own.

const { admin, driver, merchant } = ar.partners
const texts = admin.orders

const row = (page: Page, number: number) => page.getByRole('main').getByRole('link').filter({ hasText: `#${number}` })
const idOf = async (call: Call, number: number) => ((await call('GET', `orders?select=id&number=eq.${number}`)) as { id: string }[])[0]!.id
const available = (call: Call) => call('PATCH', 'drivers?is_available=eq.false', { is_available: true })

const helpTab = (page: Page) => page.getByRole('radio', { name: new RegExp(`^${texts.tabs.help}`) })
async function suspend(asAdmin: Call, phone: string) {
  const [account] = (await asAdmin('GET', `profiles?select=id&phone=eq.${encodeURIComponent(phone)}`)) as { id: string }[]
  await asAdmin('POST', 'rpc/set_account_status', { p_profile_id: account!.id, p_status: 'suspended' })
}

/** An admin with the order on the screen, found the way somebody on the phone would ask for it. */
async function findOrder(browser: Browser, phone: string, number: number, viewport = LAPTOP) {
  const page = await signInPartner(browser, phone, viewport)
  await expect(title(page, admin.nav.orders)).toBeVisible()
  await page.getByRole('searchbox', { name: texts.search, exact: true }).fill(String(number))
  await row(page, number).click()
  await expect(page.getByText(texts.history, { exact: true })).toBeVisible()
  return page
}

async function assignTo(page: Page, name: string) {
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('radio', { name, exact: true }).click()
  await press(page, texts.assignConfirm)
  await expect(sheet).toHaveCount(0)
}

for (const [device, viewport, phones] of [
  ['a phone', PHONE, ['+201100000110', '+201100000111', '+201100000112', '+201100000113', '+201100000114']],
  ['a laptop', LAPTOP, ['+201100000115', '+201100000116', '+201100000117', '+201100000118', '+201100000119']],
] as const) {
  test(`an admin gives an order to a driver, and moves it to another one, on ${device}`, async ({ browser }) => {
    test.slow()
    const [merchantPhone, customer, firstPhone, secondPhone, boss] = phones
    // The drivers of a first try stay in the town, and a second one would find two of each name.
    const family = `${device === 'a phone' ? 'سامح' : 'وائل'}${' تاني'.repeat(test.info().retry)}`
    const names = [`${family} الأول`, `${family} التاني`]
    const { call } = await openStore(merchantPhone, `مشويات الإسناد ${names[0]!}`)
    await seedCustomer({ phone: customer, name: 'منى أحمد' })
    const asAdmin = await seedAdmin(boss)
    const [first, second] = names as [string, string]
    await available(await seedDriver({ phone: firstPhone, name: first, admin: asAdmin }))
    // The second one is not available. The admin called them.
    await seedDriver({ phone: secondPhone, name: second, admin: asAdmin })
    const number = await createTestOrder(merchantPhone, customer)
    await call('POST', 'rpc/accept_order', { p_order_id: await idOf(call, number), p_prep_minutes: 20 })
    const [one, two] = [await signInPartner(browser, firstPhone), await signInPartner(browser, secondPhone)]

    const page = await findOrder(browser, boss, number, viewport)
    await press(page, texts.assign)
    await assignTo(page, first)
    const given = fill(driver.orders.assigned, { number: `#${number}` })
    // Realtime may be slow while the stack is new. Their page asks by itself every 15 seconds.
    await expect(one.getByText(given, { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText(texts.toStore, { exact: true })).toBeVisible()

    // Whom the admin calls is whom they mean.
    await press(page, texts.move)
    const choices = page.getByRole('dialog')
    await choices.getByRole('link', { name: fill(texts.callFor, { name: second }), exact: true }).click()
    await expect(choices.getByRole('radio', { name: second, exact: true })).toBeChecked()
    await press(page, texts.assignConfirm)
    await expect(choices).toHaveCount(0)
    await expect(two.getByText(given, { exact: true })).toBeVisible({ timeout: 20_000 })
    // Realtime cannot tell the first one, who may not read it any more. Their page asks by itself.
    await expect(one.getByText(fill(driver.orders.goneToast, { number: `#${number}` }), { exact: true })).toBeVisible({ timeout: 25_000 })
    await expect(one.getByText(given, { exact: true })).toHaveCount(0)

    await two.goto(`${PARTNERS}/driver/orders/${await idOf(asAdmin, number)}?tab=mine`)
    await press(two, driver.orders.pickUp)
    await press(two, driver.orders.pickUpConfirm)
    // From here on nobody can call it off.
    await expect(page.getByText(texts.pickedUpNotice, { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: texts.cancel, exact: true })).toHaveCount(0)
    await press(page, texts.deliver)
    await press(page, texts.deliverConfirm)
    await expect(page.getByText(texts.closed, { exact: true })).toBeVisible()
    await expect(page.getByText(texts.byLaffa, { exact: true })).toBeVisible()
    await expect(two.getByText(driver.orders.state.delivered, { exact: true }).first()).toBeVisible()
  })
}

test('an admin cancels an order, and everybody hears of it', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, driverPhone, boss] = ['+201100000120', '+201100000121', '+201100000122', '+201100000123']
  const { call } = await openStore(merchantPhone, 'مشويات الإلغاء')
  const asCustomer = await seedCustomer({ phone: customer, name: 'كريم عادل' })
  const asDriver = await seedDriver({ phone: driverPhone, name: 'رامي الإلغاء', admin: await seedAdmin(boss) })
  await available(asDriver)
  const number = await createTestOrder(merchantPhone, customer)
  const id = await idOf(call, number)
  await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
  await asDriver('POST', 'rpc/claim_order', { p_order_id: id })

  const bike = await signInPartner(browser, driverPhone)
  await expect(row(bike, number)).toBeVisible()
  const store = await signInPartner(browser, merchantPhone, LAPTOP)
  await store.goto(`${PARTNERS}/merchant/orders/${id}?tab=active`)
  await expect(store.getByText('رامي الإلغاء').first()).toBeVisible()
  const page = await (await browser.newContext({ viewport: PHONE })).newPage()
  await open(page, `${WEB}/login`)
  await enterPhone(page, customer)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  await open(page, `${WEB}/orders/${id}`)
  await expect(page.getByRole('heading', { level: 2, name: ar.web.order.head.driver_assigned, exact: true })).toBeVisible()

  const office = await findOrder(browser, boss, number)
  await press(office, texts.cancel)
  await office.getByRole('dialog').getByRole('radio', { name: texts.reasons.customer, exact: true }).click()
  await office.getByRole('dialog').getByRole('button', { name: texts.cancel, exact: true }).click()
  await expect(office.getByText(texts.cancelled, { exact: true })).toBeVisible()

  await expect(bike.getByText(fill(driver.orders.cancelledToast, { number: `#${number}` }), { exact: true })).toBeVisible()
  await expect(store.getByText(texts.reasons.customer, { exact: true })).toBeVisible()
  await expect(store.getByText(merchant.orders.state.cancelled, { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: ar.web.order.head.cancelled, exact: true })).toBeVisible()
  // The reason is between Laffa and the store.
  await expect(page.getByText(texts.reasons.customer)).toHaveCount(0)
  expect(await asCustomer('GET', `order_contacts?select=order_id&order_id=eq.${id}`)).toHaveLength(1)
  expect(await asDriver('GET', `order_contacts?select=order_id&order_id=eq.${id}`)).toEqual([])
  const why = `order_cancel_reasons?select=reason&order_id=eq.${id}`
  expect(await call('GET', why)).toEqual([{ reason: texts.reasons.customer }])
  for (const other of [asCustomer, asDriver]) expect(await other('GET', why)).toEqual([])
})

for (const [locale, merchantPhone, customer, driverPhone, boss] of [
  ['ar', '+201100000124', '+201100000125', '+201100000126', '+201100000127'],
  ['en', '+201100000128', '+201100000129', '+201100000130', '+201100000131'],
] as const) {
  test(`every page about the orders fits every screen of an admin (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { call } = await openStore(merchantPhone, `مأكولات ومشويات الحاج عبد العزيز الأصلية ${locale}`)
    await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    const asAdmin = await seedAdmin(boss)
    const asDriver = await seedDriver({ phone: driverPhone, name: 'محمود سيد عبد الحميد', admin: asAdmin })
    await available(asDriver)

    const pending = await idOf(call, await createTestOrder(merchantPhone, customer))
    const accepted = async () => {
      const id = await idOf(call, await createTestOrder(merchantPhone, customer))
      await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
      return id
    }
    const failed = await accepted()
    await asDriver('POST', 'rpc/claim_order', { p_order_id: failed })
    await asDriver('POST', 'rpc/mark_picked_up', { p_order_id: failed })
    await asDriver('POST', 'rpc/mark_failed', { p_order_id: failed, p_failure: 'absent' })
    const pickedUp = await accepted()
    await asDriver('POST', 'rpc/claim_order', { p_order_id: pickedUp })
    await asDriver('POST', 'rpc/mark_picked_up', { p_order_id: pickedUp })
    const assigned = await accepted()
    await asDriver('POST', 'rpc/claim_order', { p_order_id: assigned })
    const late = await accepted()

    const words = locale === 'ar' ? ar : en
    const own = words.partners.admin.orders
    await changeAccount(boss, { locale })
    const page = await signInPartner(browser, boss, LAPTOP)
    // A quarter of an hour later nobody has taken them.
    await page.clock.setFixedTime(new Date(Date.now() + 14 * 60_000))
    const said = listen(page)
    const pages: [name: string, path: string, button?: string][] = [
      ['help', 'orders'], ['active', 'orders?tab=active'], ['done', 'orders?tab=done'], ['none', 'orders?number=999999'], ['more', 'more'],
      ['silent', `orders/${pending}`], ['late', `orders/${late}`], ['with-driver', `orders/${assigned}`], ['on-the-way', `orders/${pickedUp}`],
      ['failed', `orders/${failed}?tab=done`],
      ['ask-assign', `orders/${late}`, own.assign], ['ask-cancel', `orders/${late}`, own.cancel], ['ask-release', `orders/${assigned}`, own.release],
      ['ask-deliver', `orders/${pickedUp}`, own.deliver], ['ask-fail', `orders/${pickedUp}`, own.fail],
    ]
    for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
      await page.setViewportSize(viewport)
      for (const [name, path, button] of pages) {
        await page.goto(`${PARTNERS}/admin/${path}`)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.getByRole('main')).toHaveCount(1)
        if (button) {
          await press(page, button)
          await expect(page.getByRole('dialog')).toBeVisible()
        }
        // The other tests bring their drivers too, so the list is long.
        if (name === 'ask-assign') await expect(page.getByRole('button', { name: own.assignConfirm, exact: true })).toBeInViewport({ ratio: 1 })
        await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        expect.soft(await layoutProblems(page), `${name} at ${viewport.width}`).toEqual([])
        if (viewport.width !== 360 || locale === 'en') {
          await page.screenshot({
            path: fileURLToPath(new URL(`./screens/admin-orders-${locale}-${viewport.width}-${name}.png`, import.meta.url)),
            fullPage: viewport !== LAPTOP && !button,
          })
        }
      }
    }
    await page.setViewportSize(NARROW)
    await page.goto(`${PARTNERS}/admin/orders/${assigned}`)
    await expect(page.getByText(own.history, { exact: true })).toBeVisible()
    expect(await layoutProblems(page)).toEqual([])
    // A page that differs from what the server sent says so here.
    expect(said).toEqual([])
  })
}

test('an order whose driver was suspended needs help, and goes to another one', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, lost, next, boss] = ['+201100000670', '+201100000671', '+201100000672', '+201100000673', '+201100000674']
  const family = `عماد${' تاني'.repeat(test.info().retry)}`
  const { call } = await openStore(merchantPhone, 'مشويات المندوب الموقوف')
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const asAdmin = await seedAdmin(boss)
  const asLost = await seedDriver({ phone: lost, name: `${family} الموقوف`, admin: asAdmin })
  const asNext = await seedDriver({ phone: next, name: `${family} البديل`, admin: asAdmin })
  for (const one of [asLost, asNext]) await available(one)
  const number = await createTestOrder(merchantPhone, customer)
  const id = await idOf(call, number)
  await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
  await asLost('POST', 'rpc/claim_order', { p_order_id: id })
  await suspend(asAdmin, lost)

  const page = await signInPartner(browser, boss, LAPTOP)
  await helpTab(page).click()
  await expect(row(page, number)).toContainText(texts.driverSuspended)
  await row(page, number).click()
  await expect(page.getByText(texts.driverSuspendedHint, { exact: true })).toBeVisible()
  await press(page, texts.move)
  await assignTo(page, `${family} البديل`)
  await expect(page.getByText(texts.driverSuspendedHint, { exact: true })).toHaveCount(0)
  await expect(row(page, number)).toHaveCount(0)
  expect(await asNext('GET', `orders?select=status&id=eq.${id}`)).toEqual([{ status: 'driver_assigned' }])
  expect(await asLost('GET', `orders?select=status&id=eq.${id}`)).toEqual([])
})

test('a new order of a store that was suspended needs help, and is cancelled', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, boss] = ['+201100000675', '+201100000676', '+201100000677']
  await openStore(merchantPhone, 'مشويات المحل الموقوف')
  const mine = await seedCustomer({ phone: customer, name: 'كريم عادل' })
  const asAdmin = await seedAdmin(boss)
  const number = await createTestOrder(merchantPhone, customer)
  await suspend(asAdmin, merchantPhone)

  const page = await signInPartner(browser, boss, LAPTOP)
  await helpTab(page).click()
  await expect(row(page, number)).toContainText(texts.storeSuspended)
  await row(page, number).click()
  await expect(page.getByText(texts.storeSuspendedNewHint, { exact: true })).toBeVisible()
  await press(page, texts.cancel)
  const sheet = page.getByRole('dialog')
  // The reason that fits is chosen already.
  await expect(sheet.getByRole('radio', { checked: true })).toHaveAccessibleName(texts.storeSuspended)
  await sheet.getByRole('button', { name: texts.cancel, exact: true }).click()
  await expect(page.getByText(texts.cancelled, { exact: true })).toBeVisible()
  expect(await mine('GET', `orders?select=status&number=eq.${number}`)).toEqual([{ status: 'cancelled' }])
})
