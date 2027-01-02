import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, callAs, type Call, changeAccount, createTestOrder, discount, en, enterCode, enterPassword, enterPhone, enterProfile, fakeUploads, field, fill, follow, freePhone, keepCookies,
  LAPTOP, listen, makePhoto, moveTestOrder, open, openStore, PARTNERS, PHONE, placeOf, press, seedAccount, seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// A whole order: a customer sends it, the store accepts it, a driver brings it, and the customer says how it was.
// Only this test has a real driver. For the others test-orders.sql moves the order.

const { web, shared, partners } = ar
const { merchant, driver: driving } = partners
const { order: texts, complaint, review } = web

/** The texts as somebody reads them: formatPrice keeps the number and the currency on one line. */
const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
const status = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true })
const placeButton = (page: Page) => page.getByRole('button', { name: starting(web.cart.place) })

async function visitor(browser: Browser, call: Call, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  await keepCookies(page)
  return { page, said: listen(page), uploads: await fakeUploads(page) }
}

async function signIn(page: Page, phone: string) {
  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
}

/** One small plate of kofta, for 120. */
async function addKofta(page: Page, storeId: string) {
  await open(page, `${WEB}/stores/${storeId}`)
  await press(page, fill(web.item.addNamed, { name: 'كفتة مشوية' }))
  const sheet = page.getByRole('dialog')
  await sheet.getByRole('radio', { name: 'صغير' }).click()
  await sheet.getByRole('button', { name: starting(web.item.addPrice) }).click()
  await expect(sheet).toHaveCount(0)
}

/** From the page after the order to the order itself. Returns its number. */
async function followOrder(page: Page) {
  await expect(title(page, texts.sentTitle)).toBeVisible()
  await follow(page, texts.track)
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/)
  const name = await page.getByRole('heading', { level: 1, name: /#\d+/ }).textContent()
  return Number(/#(\d+)/.exec(name ?? '')![1])
}

const ordersOf = async (call: Call) => (await call('GET', 'orders?select=id,number,items_total_cents&order=number')) as { id: string; number: number; items_total_cents: number }[]

test('a guest orders, follows the order to the door, and says how it was', { tag: '@iphone' }, async ({ browser }) => {
  test.slow()
  // Both may run at the same time, so each has people of its own.
  const isIphone = test.info().project.name === 'iphone'
  // One number for each try: a second code is refused for 45 seconds.
  const customer = (isIphone ? ['+201000000011', '+201000000012'] : ['+201000000008', '+201000000009'])[test.info().retry]!
  const [phone, driver, boss] = isIphone ? ['+201100000700', '+201100000701', '+201100000702'] : ['+201100000060', '+201100000061', '+201100000059']
  const name = isIphone ? 'مشويات الآيفون' : 'مشويات الرحلة'
  await freePhone(customer)
  const { call, storeId } = await openStore(phone!, name)
  await seedDriver({ phone: driver!, name: 'محمود سيد', admin: await seedAdmin(boss!) })
  const store = await signInPartner(browser, phone!, LAPTOP)
  const bike = await signInPartner(browser, driver!)
  await press(bike, driving.shift.start)
  await press(store, merchant.reception.start)
  const { page, said, uploads } = await visitor(browser, call)

  // The cart and the address come first, and an account only then.
  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  await field(page, web.address.street).fill('شارع المدارس عمارة 12')
  await field(page, web.cart.note).fill('من غير شطة')
  await follow(page, web.cart.signIn)
  await enterPhone(page, customer)
  await enterCode(page)
  await enterProfile(page, 'سارة محمود')
  await expect(page).toHaveURL(`${WEB}/cart`)
  await expect(field(page, web.address.street)).toHaveValue('شارع المدارس عمارة 12')
  await expect(field(page, web.cart.note)).toHaveValue('من غير شطة')
  // 120 and the delivery to El Hamra.
  await expect(placeButton(page)).toContainText('135')
  await placeButton(page).click()

  const number = await followOrder(page)
  await expect(status(page, texts.head.pending)).toBeVisible()
  await expect(page.getByRole('button', { name: texts.cancel, exact: true })).toBeVisible()
  // Safari allows notifications only for a site on the home screen.
  if (isIphone) await expect(page.getByText(shared.push.state.homeScreen, { exact: true })).toBeVisible()

  const row = store.getByRole('main').getByRole('link').filter({ hasText: `#${number}` })
  await expect(row).toContainText('سارة محمود')
  await row.click()
  await expect(store.getByText('من غير شطة')).toBeVisible()
  // The store has no business with either.
  await expect(store.getByText('شارع المدارس')).toHaveCount(0)
  await expect(store.getByText(customer.slice(3))).toHaveCount(0)
  await press(store, merchant.orders.accept)
  await press(store, merchant.orders.acceptConfirm)

  // Every driver of the town sees the offer, so it says nothing about who ordered.
  const offer = bike.getByRole('article', { name, exact: true })
  await expect(offer).toContainText('135')
  await expect(offer).not.toContainText('سارة')
  await expect(offer).not.toContainText('شارع المدارس')

  // Nobody touches the page of the customer. It would ask by itself after 30 seconds, and all this takes less.
  await expect(status(page, texts.head.accepted)).toBeVisible()
  await expect(page.getByRole('button', { name: texts.cancel, exact: true })).toHaveCount(0)
  await offer.getByRole('button', { name: driving.offers.accept, exact: true }).click()
  await press(bike, driving.offers.askConfirm)
  await expect(title(bike, `أوردر #${number}`)).toBeVisible()
  await expect(bike.getByText('شارع المدارس عمارة 12')).toBeVisible()
  await expect(bike.getByRole('link', { name: fill(driving.orders.callCustomer, { name: 'سارة محمود' }), exact: true })).toHaveAttribute('href', `tel:${customer}`)
  await expect(status(page, texts.head.driver_assigned)).toBeVisible()
  await expect(page.getByRole('link', { name: texts.callCourier, exact: true })).toHaveAttribute('href', `tel:${driver}`)
  await press(bike, driving.orders.pickUp)
  await press(bike, driving.orders.pickUpConfirm)
  await expect(status(page, texts.head.picked_up)).toBeVisible()
  await press(bike, driving.orders.deliver)
  await press(bike, driving.orders.deliverConfirm)
  await expect(status(page, texts.head.delivered)).toBeVisible()
  await expect(page.getByRole('link', { name: texts.callCourier, exact: true })).toHaveCount(0)

  const card = page.getByRole('region', { name: review.title, exact: true })
  await expect(card.getByRole('button', { name: review.send, exact: true })).toBeDisabled()
  await card.getByRole('radiogroup', { name }).getByRole('radio').nth(3).click()
  await card.getByRole('textbox').fill('الكفتة وصلت سخنة')
  await card.getByRole('button', { name: review.send, exact: true }).click()
  await expect(page.getByText(review.thanks, { exact: true })).toBeVisible()
  await expect(card).toHaveCount(0)

  await follow(page, complaint.ask)
  await expect(title(page, complaint.ask)).toBeVisible()
  await page.getByRole('radio', { name: complaint.missing_item, exact: true }).click()
  await field(page, complaint.description).fill('الطحينة مجاتش')
  await page.locator('input[type=file]').setInputFiles(await makePhoto(page))
  await expect(page.getByText(shared.upload.done, { exact: true })).toHaveCount(1)
  await press(page, complaint.send)
  const problem = page.getByRole('region', { name: fill(complaint.problem, { kind: complaint.missing_item }), exact: true })
  await expect(problem).toContainText('الطحينة مجاتش')
  await expect(problem).toContainText(complaint.open)
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/)
  expect(uploads.map(({ kind }) => kind)).toEqual(['complaint_photo'])
  // An iPhone writes JPEG, and the WebKit of this test, which runs on Linux, writes WebP.
  expect(['image/webp', 'image/jpeg']).toContain(uploads[0]!.type)
  expect(uploads[0]!.bytes.length).toBeGreaterThan(100)
  // It is between the customer and Laffa.
  expect(await call('GET', 'complaints?select=id')).toEqual([])
  expect(await call('GET', 'driver_reviews?select=order_id')).toEqual([])

  await page.goto(`${WEB}/stores/${storeId}/reviews`)
  await expect(page.getByRole('article', { name: 'سارة', exact: true })).toContainText('الكفتة وصلت سخنة')
  expect(said).toEqual([])
})

test('a customer with an address orders on a laptop, cancels, and orders again', async ({ browser }) => {
  test.slow()
  const [phone, customer, driver] = ['+201100000062', '+201100000063', '+201100000064']
  const { call, storeId } = await openStore(phone, 'مشويات اللابتوب')
  await seedCustomer({ phone: customer, name: 'منى علي' })
  await seedAccount({ phone: driver, name: 'أحمد حسن', role: 'driver' })
  const { page, said } = await visitor(browser, call, LAPTOP)
  await signIn(page, customer)
  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  await expect(page.getByRole('radio', { name: /^البيت/ })).toBeChecked()
  await expect(placeButton(page)).toContainText('135')
  await placeButton(page).click()

  const cancelled = await followOrder(page)
  await press(page, texts.cancel)
  await press(page, texts.cancelYes)
  await expect(status(page, texts.head.cancelled)).toBeVisible()
  await press(page, texts.again)
  await expect(page).toHaveURL(`${WEB}/cart`)
  await expect(placeButton(page)).toContainText('135')
  await placeButton(page).click()
  const number = await followOrder(page)
  expect(number).toBeGreaterThan(cancelled)

  const [, second] = await ordersOf(call)
  await call('POST', 'rpc/accept_order', { p_order_id: second!.id, p_prep_minutes: 20 })
  await expect(status(page, texts.head.accepted)).toBeVisible()
  // All of it is in sight at once.
  await expect(page.getByText('شارع الجيش بيت 14')).toBeVisible()
  await moveTestOrder(number, 'driver_assigned', driver)
  await moveTestOrder(number, 'picked_up')
  await moveTestOrder(number, 'delivered')
  await expect(status(page, texts.head.delivered)).toBeVisible()

  // The form stands over the page, and neither of them forgets what is in it.
  const stars = page.getByRole('radiogroup', { name: 'مشويات اللابتوب' }).getByRole('radio')
  await stars.nth(4).click()
  await follow(page, complaint.ask)
  const dialog = page.getByRole('dialog', { name: complaint.ask, exact: true })
  await field(page, complaint.description).fill('اتأخر ساعة')
  await page.setViewportSize(PHONE)
  await expect(title(page, complaint.ask)).toBeVisible()
  await expect(field(page, complaint.description)).toHaveValue('اتأخر ساعة')
  await page.setViewportSize(LAPTOP)
  await dialog.getByRole('radio', { name: complaint.delay, exact: true }).click()
  await dialog.getByRole('button', { name: complaint.send, exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('region', { name: fill(complaint.problem, { kind: complaint.delay }), exact: true })).toBeVisible()
  await expect(stars.nth(4)).toBeChecked()

  await follow(page, web.nav.orders)
  const past = page.getByRole('region', { name: web.orders.past, exact: true }).getByRole('listitem')
  await expect(past).toHaveCount(2)
  await expect(past.first()).toContainText(web.orders.state.delivered)
  expect(said).toEqual([])
})

test('nobody pays a price they did not see', async ({ browser }) => {
  const [phone, customer] = ['+201100000065', '+201100000066']
  const { call, storeId } = await openStore(phone, 'مشويات السعر')
  await seedCustomer({ phone: customer, name: 'منى علي' })
  const { page } = await visitor(browser, call)
  await signIn(page, customer)
  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  await expect(placeButton(page)).toContainText('135')
  await call('POST', 'offers', discount(storeId))
  await placeButton(page).click()
  const question = page.getByRole('alertdialog', { name: web.cart.priceTitle, exact: true })
  await expect(question).toContainText('111')
  expect(await ordersOf(call)).toEqual([])
  await question.getByRole('button', { name: starting(web.cart.priceYes) }).click()
  await expect(title(page, texts.sentTitle)).toBeVisible()
  expect(await ordersOf(call)).toMatchObject([{ items_total_cents: 9600 }])
})

test('an order whose answer got lost is not sent twice', async ({ browser }) => {
  const [phone, customer] = ['+201100000067', '+201100000068']
  const { call, storeId } = await openStore(phone, 'مشويات النت')
  await seedCustomer({ phone: customer, name: 'منى علي' })
  const { page } = await visitor(browser, call)
  await signIn(page, customer)
  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  // The order arrives, and the connection drops before the answer.
  await page.route('**/rest/v1/rpc/place_order', async (route) => {
    await route.fetch()
    await route.abort()
  }, { times: 1 })
  await placeButton(page).click()
  await expect(page.getByRole('alert').filter({ hasText: web.cart.offline })).toBeVisible()
  // They take another one, load the page again, and try again.
  await press(page, fill(web.item.more, { name: 'كفتة مشوية' }))
  await expect(placeButton(page)).toContainText('255')
  await page.reload()
  await expect(placeButton(page)).toContainText('255')
  await placeButton(page).click()
  await expect(title(page, texts.sentTitle)).toBeVisible()
  expect(await ordersOf(call)).toMatchObject([{ items_total_cents: 12_000 }])
})

test('an order is nobody else’s business', async ({ browser }) => {
  const [phone, customer, other] = ['+201100000069', '+201100000070', '+201100000071']
  const { call } = await openStore(phone, 'مشويات الخصوصية')
  await seedAccount({ phone: customer, name: 'منى علي' })
  await seedAccount({ phone: other, name: 'هبة سعيد' })
  await createTestOrder(phone, customer)
  const [first] = await ordersOf(call)
  const { page } = await visitor(browser, call)
  await signIn(page, other)
  await open(page, `${WEB}/orders/${first!.id}`)
  await expect(page.getByRole('heading', { name: texts.errors.not_found, exact: true })).toBeVisible()
  await expect(page.getByText('مشويات الخصوصية')).toHaveCount(0)
  const theirs = await callAs(other)
  for (const table of ['orders', 'order_items', 'order_payments', 'order_contacts', 'order_status_history']) {
    expect(await theirs('GET', `${table}?select=*`), table).toEqual([])
  }
  await expect(theirs('POST', 'rpc/cancel_order', { p_order_id: first!.id })).rejects.toThrow('order_not_found')
})

for (const [locale, phone, customer, driver] of [
  ['ar', '+201100000072', '+201100000073', '+201100000074'], ['en', '+201100000075', '+201100000076', '+201100000077'],
] as const) {
  test(`every page of an order fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { call, storeId } = await openStore(phone, `مشويات ومأكولات الحاج عبد العزيز الأصلية ${locale}`)
    const mine = await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    await seedAccount({ phone: driver, name: 'محمود سيد عبد الحميد', role: 'driver' })
    // Each of them on its usual way to where it stays.
    const ways = {
      pending: [], accepted: ['accepted'], driver: ['accepted', 'driver_assigned'], pickedUp: ['accepted', 'driver_assigned', 'picked_up'],
      delivered: ['accepted', 'driver_assigned', 'picked_up', 'delivered'], problem: ['accepted', 'driver_assigned', 'picked_up', 'delivered'],
      rejected: ['rejected'], cancelled: ['cancelled'], failed: ['accepted', 'driver_assigned', 'picked_up', 'failed'],
    }
    const paths: Record<string, string> = { orders: 'orders', cart: 'cart', account: 'account', addresses: 'account/addresses', 'address-new': 'account/addresses/new' }
    for (const [name, steps] of Object.entries(ways)) {
      const number = await createTestOrder(phone, customer)
      const id = (await ordersOf(mine)).find((one) => one.number === number)!.id
      for (const step of steps) {
        if (step === 'accepted') await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
        else await moveTestOrder(number, step, step === 'driver_assigned' ? driver : undefined)
      }
      paths[`order-${name}`] = `orders/${id}`
      if (name === 'delivered') paths['order-report'] = `orders/${id}/problem`
      if (name === 'problem') {
        await mine('POST', 'rpc/open_complaint', { p_order_id: id, p_kind: 'other', p_description: 'الأكل وصل بارد والعلبة مفتوحة. '.repeat(5), p_photos: [] })
        await mine('POST', 'rpc/review_order', { p_order_id: id, p_store_stars: 3, p_comment: '' })
      }
    }
    const [address] = (await mine('GET', 'customer_addresses?select=id')) as { id: string }[]
    paths['address-edit'] = `account/addresses/${address!.id}`

    const { page, said } = await visitor(browser, call, LAPTOP)
    await changeAccount(customer, { locale })
    await signIn(page, customer)
    const words = locale === 'ar' ? ar : en
    await open(page, `${WEB}/stores/${storeId}`)
    await press(page, fill(words.web.item.addNamed, { name: 'كباب' }))

    for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
      await page.setViewportSize(viewport)
      for (const [screen, path] of Object.entries(paths)) {
        await page.goto(`${WEB}/${path}`)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.locator('main')).toHaveCount(1)
        await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect.soft(wider, `${screen} at ${viewport.width}`).toBe(0)
        if (viewport.width !== 360 || locale === 'en') {
          await page.screenshot({ path: fileURLToPath(new URL(`./screens/customer-${locale}-${viewport.width}-${screen}.png`, import.meta.url)), fullPage: true })
        }
      }
    }
    // A page that differs from what the server sent says so here.
    expect(said).toEqual([])
  })
}

test('a store that closes while the cart is full takes no order, and takes it once it is open again', async ({ browser }) => {
  test.slow()
  const [phone, customer] = ['+201100000662', '+201100000663']
  const { call, storeId } = await openStore(phone, 'مشويات بتقفل')
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const store = await signInPartner(browser, phone, LAPTOP)
  await open(store, `${PARTNERS}/merchant/store/hours`)
  const accepting = store.getByRole('switch', { name: merchant.store.accepting, exact: true })
  const { page, said } = await visitor(browser, call)
  await signIn(page, customer)
  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  await expect(placeButton(page)).toContainText('135')

  await accepting.click()
  await expect(store.getByText(merchant.store.paused, { exact: true })).toBeVisible()
  // The cart was read while the store was open.
  await placeButton(page).click()
  await expect(page.getByRole('dialog').or(page.getByRole('alertdialog'))).toContainText(web.cart.closedTitle)
  await press(page, web.cart.ok)
  expect(await ordersOf(mine)).toEqual([])

  await accepting.click()
  await expect(store.getByText(merchant.store.open, { exact: true })).toBeVisible()
  await open(page, `${WEB}/cart`)
  await expect(placeButton(page)).toContainText('135')
  await placeButton(page).click()
  await followOrder(page)
  expect(await ordersOf(mine)).toHaveLength(1)
  expect(said).toEqual([])
})

test('a customer adds, changes and deletes an address, and the cart knows', async ({ browser }) => {
  test.slow()
  const [phone, customer] = ['+201100000664', '+201100000665']
  const { call, storeId } = await openStore(phone, 'مشويات العناوين')
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const { page, said } = await visitor(browser, call)
  const { address } = web
  const edit = (label: string) => page.getByRole('link', { name: `${shared.common.edit} ${label}`, exact: true })
  await signIn(page, customer)
  await open(page, `${WEB}/account/addresses`)
  await expect(edit(address.home)).toBeVisible()

  await open(page, `${WEB}/account/addresses/new`)
  await page.getByRole('radio', { name: address.work, exact: true }).click()
  await field(page, address.street).fill('شارع المصنع 7')
  await press(page, shared.common.save)
  await expect(page.getByText('شارع المصنع 7')).toBeVisible()
  await edit(address.work).click()
  await expect(field(page, address.street)).toHaveValue('شارع المصنع 7')
  await field(page, address.street).fill('شارع المصنع 9')
  await press(page, shared.common.save)
  await expect(page.getByText('شارع المصنع 9')).toBeVisible()
  await expect(page.getByText('شارع المصنع 7')).toHaveCount(0)

  await addKofta(page, storeId)
  await open(page, `${WEB}/cart`)
  await expect(page.getByRole('radio', { name: new RegExp(address.work) })).toBeVisible()
  await expect(page.getByText('شارع المصنع 9')).toBeVisible()

  await open(page, `${WEB}/account/addresses`)
  await page.getByRole('button', { name: `${address.delete} ${address.work}`, exact: true }).click()
  await page.getByRole('dialog').or(page.getByRole('alertdialog')).getByRole('button', { name: address.delete, exact: true }).click()
  await expect(page.getByText(address.deleted, { exact: true })).toBeVisible()
  await expect(edit(address.work)).toHaveCount(0)
  await open(page, `${WEB}/cart`)
  await expect(page.getByText('شارع الجيش بيت 14')).toBeVisible()
  await expect(page.getByText('شارع المصنع 9')).toHaveCount(0)
  expect(said).toEqual([])
})
