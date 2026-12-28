import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  addItem, ar, type Call, changeAccount, en, enterPassword, enterPhone, fakeUploads, fill, follow, LAPTOP, listen, makePhoto, open, openStore, PHONE,
  placeOf, press, seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// An item that needs a prescription, from the menu to the bag. customer.spec.ts has the rest of an order.

const { web, shared, partners } = ar
const { merchant, driver: driving } = partners
const MEDICINE = 'أوجمنتين 1 جم'

const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
const placeButton = (page: Page) => page.getByRole('button', { name: starting(web.cart.place) })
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
