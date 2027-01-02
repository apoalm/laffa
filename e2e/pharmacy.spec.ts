import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  addItem, ar, type Call, changeAccount, en, enterPassword, enterPhone, fakeUploads, fill, follow, LAPTOP, listen, makePhoto, open, openStore, PARTNERS, PHONE,
  placeOf, press, seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// Items that need a prescription, and prescriptions that the pharmacy prices. customer.spec.ts has the rest of an order.

const { web, shared, partners } = ar
const { merchant, driver: driving, admin } = partners
const MEDICINE = 'أوجمنتين 1 جم'

const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
const placeButton = (page: Page) => page.getByRole('button', { name: starting(web.cart.place) })
/** Writes a message, and sends it with the button. */
async function say(page: Page, words: typeof ar, label: string, text: string) {
  await page.getByRole('textbox', { name: label, exact: true }).fill(text)
  await press(page, words.shared.chat.send)
}
const chatOf = (page: Page, words = ar) => page.getByRole('log', { name: words.shared.chat.tab, exact: true })
const quoteOf = (page: Page, words = ar) => page.getByRole('region', { name: words.shared.chat.quote, exact: true })
const card = (page: Page) => page.getByRole('region', { name: web.cart.rx.title, exact: true })

async function visitor(browser: Browser, call: Call, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  return { page, said: listen(page), uploads: await fakeUploads(page) }
}

/** A pharmacy with one medicine that needs a prescription, and one that does not. */
async function openPharmacy(phone: string, name: string) {
  const store = await openStore(phone, name, 'pharmacies')
  await addItem(store.call, store.grills, MEDICINE, 18_500, { p_requires_prescription: true })
  await addItem(store.call, store.grills, 'بانادول', 4800)
  return store
}

async function fillCart(page: Page, storeId: string) {
  await open(page, `${WEB}/stores/${storeId}`)
  for (const name of [MEDICINE, 'بانادول']) await press(page, fill(web.item.addNamed, { name }))
}

async function pickPhoto(page: Page) {
  await card(page).locator('input[type=file]').setInputFiles(await makePhoto(page))
  await expect(card(page).getByText(shared.upload.done, { exact: true })).toBeVisible()
}

test('a guest orders a medicine, and only the pharmacy sees the prescription', async ({ browser }) => {
  test.slow()
  const [phone, driver, boss, customer] = ['+201100000140', '+201100000141', '+201100000142', '+201100000143']
  const { call, storeId } = await openPharmacy(phone, 'صيدلية الرحلة')
  const courier = await seedDriver({ phone: driver, name: 'محمود سيد', admin: await seedAdmin(boss) })
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const store = await signInPartner(browser, phone, LAPTOP)
  const bike = await signInPartner(browser, driver)
  await press(bike, driving.shift.start)
  await press(store, merchant.reception.start)
  const { page, said, uploads } = await visitor(browser, call)

  // The cart fills without an account, and waits for one.
  await fillCart(page, storeId)
  await open(page, `${WEB}/cart`)
  await expect(card(page)).toContainText(web.cart.rx.guest)
  await page.screenshot({ path: fileURLToPath(new URL('./screens/pharmacy-ar-390-cart-guest.png', import.meta.url)), fullPage: true })
  await page.getByLabel(web.cart.note, { exact: true }).fill('للأطفال')
  await follow(page, web.cart.signIn)
  await enterPhone(page, customer)
  await enterPassword(page)
  await expect(page).toHaveURL(`${WEB}/cart`)
  await expect(page.getByLabel(web.cart.note, { exact: true })).toHaveValue('للأطفال')

  // 185 and 48, and the delivery to El Hamra.
  await expect(placeButton(page)).toContainText('248')
  await placeButton(page).click()
  await expect(card(page).getByRole('alert')).toContainText(shared.errors.prescription_required)
  await pickPhoto(page)
  expect(uploads.map(({ kind }) => kind)).toEqual(['prescription'])
  await placeButton(page).click()
  await expect(title(page, web.order.sentTitle)).toBeVisible()
  const [order] = (await mine('GET', 'orders?select=id,number,note,has_prescription')) as { id: string; number: number; note: null; has_prescription: boolean }[]
  expect(order).toMatchObject({ note: null, has_prescription: true })
  await follow(page, web.order.track)
  await press(page, web.order.details)
  await expect(page.getByText('للأطفال')).toBeVisible()

  await store.getByRole('main').getByRole('link').filter({ hasText: `#${order!.number}` }).click()
  await expect(store.getByText(merchant.rx.check, { exact: true })).toBeVisible()
  await expect(store.getByRole('button', { name: fill(shared.upload.open, { name: merchant.rx.photo }), exact: true })).toBeVisible()
  await expect(store.getByText('للأطفال')).toBeVisible()
  await store.screenshot({ path: fileURLToPath(new URL('./screens/pharmacy-ar-1280-order.png', import.meta.url)) })
  await press(store, merchant.orders.accept)
  await press(store, merchant.orders.acceptConfirm)

  await bike.getByRole('article', { name: 'صيدلية الرحلة', exact: true }).getByRole('button', { name: driving.offers.accept, exact: true }).click()
  await press(bike, driving.offers.askConfirm)
  await expect(title(bike, `أوردر #${order!.number}`)).toBeVisible()
  await expect(bike.getByText(driving.orders.bag, { exact: true })).toBeVisible()
  for (const secret of [MEDICINE, 'بانادول', 'للأطفال']) await expect(bike.getByText(secret)).toHaveCount(0)
  // Not only the page: the database tells them nothing either.
  expect(await courier('GET', 'orders?select=number,note,has_prescription')).toEqual([{ number: order!.number, note: null, has_prescription: true }])
  for (const path of ['order_items?select=*', 'order_private_notes?select=*', 'orders?select=items:order_items(*)&limit=1', 'media?select=*&kind=eq.prescription']) {
    expect(await courier('GET', path), path).toEqual(path.startsWith('orders') ? [{ items: [] }] : [])
  }
  await bike.screenshot({ path: fileURLToPath(new URL('./screens/pharmacy-ar-390-bag.png', import.meta.url)), fullPage: true })
  expect(said).toEqual([])
})

test('no prescription, no order, whatever the site says', async () => {
  const [phone, customer] = ['+201100000144', '+201100000147']
  const { storeId, call } = await openPharmacy(phone, 'صيدلية الأسرار')
  const mine = await seedCustomer({ phone: customer, name: 'سارة' })
  const [address] = (await mine('GET', 'customer_addresses?select=id')) as { id: string }[]
  const [medicine] = (await call('GET', `products?select=id&name=eq.${encodeURIComponent(MEDICINE)}&store_id=eq.${storeId}`)) as { id: string }[]
  const place = (path: string | null) =>
    mine('POST', 'rpc/place_order', {
      p_request_id: crypto.randomUUID(), p_store_id: storeId, p_items: [{ product_id: medicine!.id, option_ids: [], pieces: 1 }], p_address_id: address!.id,
      p_note: 'للأطفال', p_total_cents: 20_000, ...(path && { p_prescription_path: path }),
    })
  await expect(place(null)).rejects.toThrow('prescription_required')
  await expect(place('prescription/00000000-0000-4000-8000-000000000000.webp')).rejects.toThrow('prescription_missing')
  const { path } = (await mine('POST', 'rpc/create_media', { p_kind: 'prescription', p_content_type: 'image/webp', p_size_bytes: 1 })) as { path: string }
  // It is reserved, but it never reached the storage.
  await expect(place(path)).rejects.toThrow('prescription_missing')
  expect(await mine('GET', 'orders?select=id')).toEqual([])
})

for (const [locale, phone, customer] of [['ar', '+201100000148', '+201100000149'], ['en', '+201100000150', '+201100000151']] as const) {
  test(`the prescription in the cart fits every screen (${locale})`, async ({ browser }) => {
    test.slow()
    const words = locale === 'ar' ? ar : en
    const { call, storeId } = await openPharmacy(phone, `صيدلية الدكتورة منى عبد العزيز ${locale}`)
    await seedCustomer({ phone: customer, name: 'منى أحمد' })
    await changeAccount(customer, { locale })
    const { page, said } = await visitor(browser, call, LAPTOP)
    await open(page, `${WEB}/login`)
    await enterPhone(page, customer)
    await enterPassword(page)
    await expect(page).not.toHaveURL(/login/)
    const region = page.getByRole('region', { name: words.web.cart.rx.title, exact: true })
    const shoot = async (name: string) => {
      await page.evaluate(() => document.fonts.ready)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect.soft(wider, `${name} at ${viewport.width}`).toBe(0)
        await page.screenshot({ path: fileURLToPath(new URL(`./screens/pharmacy-${locale}-${viewport.width}-${name}.png`, import.meta.url)), fullPage: true })
      }
    }
    await open(page, `${WEB}/stores/${storeId}`)
    await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
    for (const name of [MEDICINE, 'بانادول']) await press(page, fill(words.web.item.addNamed, { name }))
    await shoot('store')
    await open(page, `${WEB}/cart`)
    await page.getByRole('button', { name: starting(words.web.cart.place) }).click()
    await expect(region.getByRole('alert')).toContainText(words.shared.errors.prescription_required)
    await shoot('cart-missing')
    await region.locator('input[type=file]').setInputFiles(await makePhoto(page))
    await expect(region.getByText(words.shared.upload.done, { exact: true })).toBeVisible()
    // The width of the screen changes, and the photo stays.
    await shoot('cart-done')
    await expect(region.getByText(words.shared.upload.done, { exact: true })).toBeVisible()
    expect(said).toEqual([])
  })
}

const shot = (name: string) => ({ path: fileURLToPath(new URL(`./screens/pharmacy-${name}.png`, import.meta.url)), fullPage: true })
/** The line of the quote form with this number. */
const quoteItem = (page: Page, index: number) => page.getByRole('group').filter({ has: page.getByLabel(merchant.rx.item, { exact: true }) }).nth(index)

test('a prescription goes to a pharmacy, comes back with a price, and becomes an order', async ({ browser }) => {
  test.slow()
  const [phone, driver, boss, customer, stranger] = ['+201100000160', '+201100000161', '+201100000162', '+201100000163', '+201100000164']
  const { call, storeId } = await openPharmacy(phone, 'صيدلية العرض')
  const courier = await seedDriver({ phone: driver, name: 'محمود سيد', admin: await seedAdmin(boss) })
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const other = await seedCustomer({ phone: stranger, name: 'سارة' })
  const store = await signInPartner(browser, phone, LAPTOP)
  const bike = await signInPartner(browser, driver)
  await press(bike, driving.shift.start)
  await press(store, merchant.reception.start)
  const { page, said, uploads } = await visitor(browser, call)

  // A guest signs in, and comes back to the same pharmacy.
  await open(page, `${WEB}/stores/${storeId}`)
  await page.getByRole('link', { name: starting(web.rx.title) }).click()
  await expect(page.getByRole('heading', { name: web.rx.guestTitle, exact: true })).toBeVisible()
  await page.screenshot(shot('trip-ar-390-guest'))
  await follow(page, web.rx.signIn)
  await enterPhone(page, customer)
  await enterPassword(page)
  await expect(page).toHaveURL(`${WEB}/prescription?store=${storeId}`)
  await expect(page.getByRole('heading', { name: 'صيدلية العرض', exact: true })).toBeVisible()

  const photos = page.getByRole('region', { name: web.rx.photos, exact: true })
  for (const count of [1, 2]) {
    await photos.locator('input[type=file]').setInputFiles(await makePhoto(page))
    await expect(photos.getByText(shared.upload.done, { exact: true })).toHaveCount(count)
  }
  expect(uploads.map(({ kind }) => kind)).toEqual(['prescription', 'prescription'])
  await page.getByLabel(web.rx.note, { exact: true }).fill('علبة واحدة بس')
  await page.screenshot(shot('trip-ar-390-send'))
  await press(page, web.rx.send)
  await expect(page.getByRole('heading', { name: web.rx.follow.reviewing, exact: true })).toBeVisible()
  const [request] = (await mine('GET', 'prescription_requests?select=id,number')) as { id: string; number: number }[]
  await expect(page).toHaveURL(`${WEB}/orders/${request!.id}`)
  await page.screenshot(shot('trip-ar-390-reviewing'))

  // An admin finds it by its number, sees the photos, and has nothing to press but the phones.
  const office = await signInPartner(browser, boss, LAPTOP)
  await office.getByRole('searchbox', { name: admin.orders.search, exact: true }).fill(String(request!.number))
  await office.getByRole('main').getByRole('link').filter({ hasText: `#${request!.number}` }).click()
  await expect(office.getByText('علبة واحدة بس')).toBeVisible()
  for (const count of [1, 2]) await expect(office.getByRole('button', { name: fill(shared.upload.open, { name: `${merchant.rx.photo} ${count}` }), exact: true }).first()).toBeVisible()
  await expect(office.getByText(admin.rx.event.sent, { exact: true })).toBeVisible()
  await expect(office.getByRole('button', { name: admin.orders.cancel, exact: true })).toHaveCount(0)

  // The pharmacy reads it beside the form, asks something, and hears back.
  await store.getByRole('main').getByRole('link').filter({ hasText: `#${request!.number}` }).click()
  await expect(store.getByText('علبة واحدة بس')).toBeVisible()
  await expect(store.getByRole('button', { name: fill(shared.upload.open, { name: `${merchant.rx.photo} 1` }), exact: true }).first()).toBeVisible()
  await say(store, ar, merchant.rx.chat.write, 'Panadol علبة 24 خلصت، موجود 48. تمام؟')
  await expect(chatOf(page)).toContainText('موجود 48')
  await expect(page.getByRole('heading', { name: web.rx.chat.talking, exact: true })).toBeVisible()
  await say(page, ar, web.rx.chat.write, 'ماشي، ابعت السعر')
  await expect(chatOf(store)).toContainText('ماشي، ابعت السعر')
  await expect(chatOf(office)).toContainText('موجود 48')
  await page.screenshot(shot('trip-ar-390-chat'))

  // A phone number goes nowhere, from neither side, and the admin sees the attempt.
  await say(page, ar, web.rx.chat.write, 'رقمي ٠١٠ ١٢٣٤ ٥٦٧٨')
  await expect(page.getByRole('alert')).toContainText(shared.chat.blocked)
  await page.screenshot(shot('trip-ar-390-blocked'))
  await page.getByRole('textbox', { name: web.rx.chat.write, exact: true }).fill('')
  await say(store, ar, merchant.rx.chat.write, 'كلمنا 0882331234')
  await expect(store.getByRole('alert')).toContainText(shared.chat.blocked)
  await store.getByRole('textbox', { name: merchant.rx.chat.write, exact: true }).fill('')
  await expect(chatOf(office)).toContainText('كلمنا 0882331234', { timeout: 30_000 })
  await expect(chatOf(page)).not.toContainText('0882331234')
  await expect(chatOf(store)).not.toContainText('٥٦٧٨')
  await office.screenshot(shot('trip-ar-1280-admin-chat'))

  // The prices are written beside the chat.
  await quoteItem(store, 0).getByLabel(merchant.rx.item, { exact: true }).fill('Augmentin 1g, 14 tab')
  await quoteItem(store, 0).getByLabel(merchant.rx.priceEach, { exact: true }).fill('185')
  await press(store, merchant.rx.addItem)
  await quoteItem(store, 1).getByLabel(merchant.rx.item, { exact: true }).fill('Panadol Extra')
  await quoteItem(store, 1).getByLabel(merchant.rx.pieces, { exact: true }).fill('2')
  await quoteItem(store, 1).getByLabel(merchant.rx.priceEach, { exact: true }).fill('48')
  await press(store, merchant.rx.addItem)
  await quoteItem(store, 2).getByLabel(merchant.rx.item, { exact: true }).fill('Brufen 400')
  await quoteItem(store, 2).getByRole('switch').click()
  // Three items further down, the prescription is still there to read.
  await expect(store.getByRole('button', { name: fill(shared.upload.open, { name: `${merchant.rx.photo} 1` }), exact: true }).last()).toBeInViewport({ ratio: 0.9 })
  await store.screenshot({ ...shot('trip-ar-1280-quote-form'), fullPage: false })
  await store.getByRole('button', { name: starting(merchant.rx.send) }).click()
  await expect(store.getByText(merchant.rx.sent, { exact: true })).toBeVisible()

  await open(store, `${PARTNERS}/merchant/orders/${request!.id}`)
  await expect(store.getByRole('button', { name: merchant.rx.edit, exact: true })).toBeVisible()
  await store.screenshot(shot('trip-ar-1280-waiting'))

  // The page of the customer hears of it by itself. 185 and 96, and the delivery.
  await expect(quoteOf(page)).toContainText('296')
  await expect(office.getByText(starting(admin.rx.event.quoted))).toContainText('281')
  await page.screenshot(shot('trip-ar-390-quote'))

  // The customer wants less, and the pharmacy sends another quote. The old one stays in the chat.
  await say(page, ar, web.rx.chat.write, 'علبة Panadol واحدة بس')
  await expect(chatOf(store)).toContainText('علبة Panadol واحدة بس')
  await press(store, merchant.rx.edit)
  await quoteItem(store, 1).getByLabel(merchant.rx.pieces, { exact: true }).fill('1')
  await store.getByRole('button', { name: starting(merchant.rx.send) }).click()
  await expect(quoteOf(page)).toContainText('248')
  await expect(chatOf(page).getByText(shared.chat.replaced, { exact: true })).toBeVisible()
  await office.screenshot(shot('trip-ar-1280-admin-quoted'))
  await page.screenshot(shot('trip-ar-390-second-quote'))

  // Nobody else reads any of it.
  const secrets = [
    'prescription_requests?select=id', 'prescription_images?select=image_path', 'prescription_quote_items?select=name', 'prescription_messages?select=id',
    'prescription_past_quotes?select=quoted_at', 'prescription_blocked_messages?select=id',
  ]
  for (const path of secrets) {
    expect(await courier('GET', path), path).toEqual([])
    expect(await other('GET', path), path).toEqual([])
  }

  expect(await mine('GET', 'prescription_blocked_messages?select=id')).toEqual([])
  expect(await call('GET', 'prescription_blocked_messages?select=id')).toEqual([])

  await press(page, web.rx.chat.accept)
  const sheet = page.getByRole('dialog', { name: web.rx.chat.confirm, exact: true })
  const place = sheet.getByRole('button', { name: starting(web.rx.chat.place) })
  await expect(place).toContainText('248')
  await page.screenshot({ ...shot('trip-ar-390-confirm'), fullPage: false })
  await place.click()
  await expect(page.getByRole('heading', { name: web.rx.follow.preparing, exact: true })).toBeVisible()
  await expect(page).toHaveURL(`${WEB}/orders/${request!.id}`)
  await page.screenshot(shot('trip-ar-390-accepted'))
  // The page of the admin goes on with the order, and still tells how it began.
  await expect(office.getByRole('heading', { name: `${merchant.orders.order} #${request!.number}`, exact: true })).toBeVisible()
  for (const text of [admin.rx.event.sent, admin.rx.event.firstReply, admin.rx.event.accepted]) await expect(office.getByText(text, { exact: true }).first()).toBeVisible()
  await expect(office.getByRole('main').getByRole('link').filter({ hasText: `#${request!.number}` })).toHaveCount(1)
  await office.screenshot(shot('trip-ar-1280-admin-order'))
  expect(await mine('GET', 'orders?select=id,number,status,has_prescription')).toEqual([{ ...request, status: 'accepted', has_prescription: true }])
  await open(store, `${PARTNERS}/merchant/orders/${request!.id}`)
  await expect(store.getByRole('heading', { name: `${merchant.orders.order} #${request!.number}`, exact: true })).toBeVisible()
  await expect(store.getByRole('button', { name: fill(shared.upload.open, { name: `${merchant.rx.photo} 1` }), exact: true }).first()).toBeVisible()
  // They still talk while it is prepared.
  await say(store, ar, merchant.rx.chat.write, 'بجهزه دلوقتي')
  await expect(chatOf(page)).toContainText('بجهزه دلوقتي')
  await store.screenshot(shot('trip-ar-1280-order-chat'))

  await bike.getByRole('article', { name: 'صيدلية العرض', exact: true }).getByRole('button', { name: driving.offers.accept, exact: true }).click()
  await press(bike, driving.offers.askConfirm)
  await expect(bike.getByText(driving.orders.bag, { exact: true })).toBeVisible()
  for (const secret of ['Augmentin', 'Panadol', 'علبة واحدة', 'بجهزه']) await expect(bike.getByText(secret)).toHaveCount(0)
  for (const path of [...secrets, 'order_items?select=name']) {
    expect(await courier('GET', path), path).toEqual([])
  }
  await press(bike, driving.orders.pickUp)
  await press(bike, driving.orders.pickUpConfirm)
  await press(bike, driving.orders.deliver)
  await press(bike, driving.orders.deliverConfirm)
  // The chat stays in front of whoever is in it, and says that it is closed.
  await expect(page.getByText(web.rx.chat.deliveredBody, { exact: true })).toBeVisible()
  // The chat is closed, and can still be read. The admin has all of it in one place.
  await expect(page.getByText(shared.chat.closed, { exact: true })).toBeVisible()
  await expect(chatOf(page)).toContainText('بجهزه دلوقتي')
  await page.screenshot(shot('trip-ar-390-closed'))
  await page.getByRole('tab', { name: shared.chat.details, exact: true }).click()
  await expect(page.getByText(web.rx.follow.deliveredBody, { exact: true })).toBeVisible()
  await expect(chatOf(office)).toContainText('بجهزه دلوقتي')
  await expect(office.getByText(starting(admin.rx.event.quotedAgain))).toContainText('233')
  await office.screenshot(shot('trip-ar-1280-admin-whole-order'))
  await expect(store.getByText(shared.chat.closed, { exact: true })).toBeVisible()
  await open(page, `${WEB}/orders`)
  await expect(page.getByRole('link', { name: starting(web.rx.follow.sendAgain) })).toBeVisible()
  expect(said).toEqual([])
})

for (const [locale, phone, customer, boss] of [
  ['ar', '+201100000165', '+201100000166', '+201100000169'], ['en', '+201100000167', '+201100000168', '+201100000170'],
] as const) {
  test(`a prescription fits every screen (${locale})`, async ({ browser }) => {
    test.slow()
    const words = locale === 'ar' ? ar : en
    const { rx } = words.web
    const name = `صيدلية الدكتورة منى عبد العزيز محمود ${locale}`
    const { call, storeId } = await openPharmacy(phone, name)
    const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
    await seedAdmin(boss)
    for (const one of [phone, customer, boss]) await changeAccount(one, { locale })
    const { page, said } = await visitor(browser, call, LAPTOP)
    await open(page, `${WEB}/login`)
    await enterPhone(page, customer)
    await enterPassword(page)
    await expect(page).not.toHaveURL(/login/)
    const store = await signInPartner(browser, phone, LAPTOP)
    const shoot = async (on: Page, what: string) => {
      await on.evaluate(() => document.fonts.ready)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await on.setViewportSize(viewport)
        // A chat has another layout on a phone, which comes with the next drawing of the page.
        const wider = () => on.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        await expect.soft.poll(wider, { message: `${what} at ${viewport.width}`, timeout: 5000 }).toBe(0)
        await on.screenshot(shot(`${locale}-${viewport.width}-${what}`))
      }
    }

    await open(page, `${WEB}/sections/pharmacies`)
    await expect(page.getByRole('region', { name: rx.title, exact: true })).toBeVisible()
    await shoot(page, 'section')
    await open(page, `${WEB}/prescription`)
    await page.getByRole('radio', { name, exact: true }).click()
    const photos = page.getByRole('region', { name: rx.photos, exact: true })
    await photos.locator('input[type=file]').setInputFiles(await makePhoto(page))
    await expect(photos.getByText(words.shared.upload.done, { exact: true })).toHaveCount(1)
    await page.getByLabel(rx.note, { exact: true }).fill('لو مفيش أوجمنتين كلّموني ببديل')
    await shoot(page, 'send-list')
    // The width of the screen changes, and nothing that was written is lost.
    await expect(photos.getByText(words.shared.upload.done, { exact: true })).toHaveCount(1)
    await press(page, rx.send)
    await expect(page.getByRole('heading', { name: rx.follow.reviewing, exact: true })).toBeVisible()
    await say(page, words, rx.chat.write, 'عندك Otrivin؟')
    await expect(chatOf(page, words)).toContainText('عندك Otrivin؟')
    await shoot(page, 'reviewing')

    const [request] = (await mine('GET', 'prescription_requests?select=id,number')) as { id: string; number: number }[]

    // A quarter of an hour later nobody has answered, and an admin is told.
    const office = await signInPartner(browser, boss, LAPTOP)
    await office.clock.setFixedTime(new Date(Date.now() + 14 * 60_000))
    await open(office, `${PARTNERS}/admin/orders`)
    const waiting = office.getByRole('main').getByRole('link').filter({ hasText: `#${request!.number}` })
    await expect(waiting).toContainText(name)
    await shoot(office, 'admin-list')
    await waiting.click()
    await expect(office.getByRole('note').filter({ hasText: words.partners.admin.rx.lateHint })).toBeVisible()
    await expect(office.getByRole('button', { name: fill(words.shared.upload.open, { name: words.partners.merchant.rx.photo }), exact: true }).first()).toBeVisible()
    await shoot(office, 'admin-request')

    await open(store, `${PARTNERS}/merchant/orders/${request!.id}`)
    const { merchant: shop } = words.partners
    await say(store, words, shop.rx.chat.write, 'أيوه موجود، هضيفه في العرض. أي حاجة تانية؟')
    await expect(chatOf(store, words)).toContainText('هضيفه في العرض')
    await shoot(store, 'chat')
    // The field is in sight on a laptop, however much there is beside it.
    await expect(store.getByRole('textbox', { name: shop.rx.chat.write, exact: true })).toBeInViewport({ ratio: 1 })
    // And so is what was said last, although the page was as narrow as a phone a moment ago.
    await expect(chatOf(store, words).getByText('هضيفه في العرض')).toBeInViewport({ ratio: 1 })
    // The names that only a screen reader sees stay inside the chat, and do not make the panel around it longer.
    const longer = await chatOf(store, words).evaluate((log) => {
      const panel = log.closest('section')?.firstElementChild
      return panel ? panel.scrollHeight - panel.clientHeight : null
    })
    expect(longer).toBe(0)
    await say(store, words, shop.rx.chat.write, 'wa.me/201012345678')
    await expect(store.getByRole('alert')).toBeVisible()
    await shoot(store, 'blocked')
    await store.getByRole('textbox', { name: shop.rx.chat.write, exact: true }).fill('')
    const line = store.getByRole('group').filter({ has: store.getByLabel(shop.rx.item, { exact: true }) }).first()
    await line.getByLabel(shop.rx.item, { exact: true }).fill('Augmentin 1g, 14 film-coated tablets')
    await line.getByLabel(shop.rx.priceEach, { exact: true }).fill('1560')
    await expect(store.getByText(starting(shop.rx.tooBig))).toBeVisible()
    // What was written on a wide screen is in front of whoever turns it.
    await shoot(store, 'quote-form')
    await line.getByLabel(shop.rx.priceEach, { exact: true }).fill('185')
    await store.getByRole('button', { name: starting(shop.rx.send) }).click()
    await expect(store.getByText(shop.rx.sent, { exact: true })).toBeVisible()
    await open(store, `${PARTNERS}/merchant/orders/${request!.id}`)
    await expect(store.getByRole('button', { name: shop.rx.edit, exact: true })).toBeVisible()
    await shoot(store, 'waiting')
    await store.setViewportSize(PHONE)
    await store.getByRole('tab', { name: words.shared.chat.details, exact: true }).click()
    await store.getByRole('button', { name: starting(shop.rx.photo), expanded: false }).click()
    await expect(store.getByRole('button', { name: fill(words.shared.upload.open, { name: shop.rx.photo }), exact: true })).toBeVisible()
    await store.screenshot(shot(`${locale}-390-waiting-open`))

    await expect(quoteOf(page, words)).toBeVisible()
    await expect(page.getByRole('button', { name: starting(rx.chat.place) })).toBeVisible()
    await shoot(page, 'quote')
    await page.setViewportSize({ width: 360, height: 740 })
    await press(page, rx.chat.accept)
    await expect(page.getByRole('dialog', { name: rx.chat.confirm, exact: true }).getByRole('button', { name: starting(rx.chat.place) })).toBeVisible()
    await page.screenshot({ ...shot(`${locale}-360-confirm`), fullPage: false })
    await press(page, words.shared.common.close)
    await press(page, rx.follow.decline)
    await expect(page.getByRole('dialog', { name: rx.chat.noTitle, exact: true })).toBeVisible()
    await page.screenshot({ ...shot(`${locale}-360-no`), fullPage: false })
    await press(page, rx.chat.noClose)
    await expect(page.getByRole('heading', { name: rx.follow.declined, exact: true })).toBeVisible()
    await shoot(page, 'declined')

    // How the chats of this pharmacy end.
    const [{ merchant_id: owner }] = (await call('GET', `stores?id=eq.${storeId}&select=merchant_id`)) as [{ merchant_id: string }]
    await open(office, `${PARTNERS}/admin/partners/${owner}?tab=active&chats=all`)
    await expect(office.getByText(words.partners.admin.partners.chats.attempts, { exact: true })).toBeVisible()
    await expect(office.getByRole('link', { name: new RegExp(`#${request!.number}`) })).toContainText(words.partners.admin.partners.chats.tried.pharmacy)
    await shoot(office, 'admin-pharmacy')
    await open(page, `${WEB}/orders`)
    await expect(page.getByText(words.web.orders.rx.line, { exact: true })).toBeVisible()
    await shoot(page, 'my-orders')
    await open(page, `${WEB}/stores/${storeId}`)
    await expect(page.getByRole('link', { name: starting(rx.title) })).toBeVisible()
    await shoot(page, 'store-card')
    expect(said).toEqual([])
  })
}

test('a pharmacy that cannot help says so, and the same photos go to another one', async ({ browser }) => {
  test.slow()
  const [first, second, customer] = ['+201100000680', '+201100000681', '+201100000682']
  const again = ' تاني'.repeat(test.info().retry)
  const { call, storeId } = await openPharmacy(first, `صيدلية الاعتذار${again}`)
  const other = await openPharmacy(second, `صيدلية البديل${again}`)
  const mine = await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const { page, said } = await visitor(browser, call)
  await open(page, `${WEB}/login`)
  await enterPhone(page, customer)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  await open(page, `${WEB}/prescription?store=${storeId}`)
  const photos = page.getByRole('region', { name: web.rx.photos, exact: true })
  await photos.locator('input[type=file]').setInputFiles(await makePhoto(page))
  await expect(photos.getByText(shared.upload.done, { exact: true })).toBeVisible()
  await press(page, web.rx.send)
  await expect(page.getByRole('heading', { name: web.rx.follow.reviewing, exact: true })).toBeVisible()
  const [request] = (await mine('GET', 'prescription_requests?select=id')) as { id: string }[]

  const store = await signInPartner(browser, first, LAPTOP)
  await open(store, `${PARTNERS}/merchant/orders/${request!.id}?tab=new`)
  await press(store, merchant.rx.reject)
  await store.getByRole('radio', { name: merchant.rx.reasons.none, exact: true }).click()
  await press(store, merchant.rx.rejectConfirm)

  await expect(page.getByRole('heading', { name: web.rx.follow.rejected, exact: true })).toBeVisible()
  await expect(page.getByText(merchant.rx.reasons.none).first()).toBeVisible()
  await page.getByRole('link', { name: web.rx.follow.sendElsewhere, exact: true }).first().click()
  await expect(page).toHaveURL(new RegExp(`/prescription\\?again=${request!.id}`))
  // Other tests have pharmacies in the town too.
  await page.getByRole('radio', { name: new RegExp(`^صيدلية البديل${again}( |$)`) }).click()
  await press(page, web.rx.send)
  await expect(page.getByRole('heading', { name: web.rx.follow.reviewing, exact: true })).toBeVisible()

  const sent = (await mine('GET', 'prescription_requests?select=id,store_id,status,images:prescription_images(image_path)&order=created_at')) as { store_id: string; status: string; images: { image_path: string }[] }[]
  expect(sent.map(({ store_id, status }) => [store_id, status])).toEqual([[storeId, 'rejected'], [other.storeId, 'pending']])
  expect(sent[0]!.images).toHaveLength(1)
  expect(sent[1]!.images).toEqual(sent[0]!.images)
  // Each pharmacy reads its own request only.
  expect(await call('GET', 'prescription_requests?select=status')).toEqual([{ status: 'rejected' }])
  expect(await other.call('GET', 'prescription_requests?select=status')).toEqual([{ status: 'pending' }])
  expect(said).toEqual([])
})
