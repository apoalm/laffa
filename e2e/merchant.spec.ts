import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar,
  changeAccount,
  chooseFrom,
  createTestOrder,
  en,
  enterPassword,
  enterPhone,
  fakeUploads,
  field,
  makePhoto,
  moveTestOrder,
  open,
  PARTNERS,
  press,
  seedAccount,
  seedMerchant,
  title,
} from './helpers'

// Most merchants work on a phone or on a laptop, and some on both at once. Every page has to do on either.

const { merchant, admin } = ar.partners
const { common, days } = ar.shared
const PHONE = { width: 390, height: 844 }
const LAPTOP = { width: 1280, height: 800 }
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/{{(\w+)}}/g, (_, name: string) => String(values[name]))

/** Somebody at their own device. */
async function signIn(browser: Browser, phone: string, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await fakeUploads(page)
  // CI has no bunny.net.
  await page.route('https://media.laffa.test/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 5"><path fill="teal" d="M0 0h8v5H0z"/></svg>' }),
  )
  await open(page, `${PARTNERS}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  return page
}

const row = (page: Page, name: string) => page.getByRole('main').getByRole('link').filter({ hasText: name })
const saved = (page: Page) => expect(page.getByText(common.saved, { exact: true })).toBeVisible()
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens_at: '00:00', closes_at: '00:00' }))

type Call = Awaited<ReturnType<typeof seedMerchant>>

async function addItem(call: Call, categoryId: string, name: string, cents: number, more: object = {}) {
  return (await call('POST', 'rpc/save_product', {
    p_id: null, p_updated_at: null, p_category_id: categoryId, p_name: name, p_name_en: null, p_description: null, p_image_path: null,
    p_sale_unit: 'piece', p_price_cents: cents, p_is_available: true, p_requires_prescription: false, p_groups: [], ...more,
  })) as string
}

/** What a merchant who has worked for a while has: hours, two categories and three items. */
async function openStore(phone: string, name: string, section?: string) {
  const call = await seedMerchant({ phone, name, section })
  await call('POST', 'rpc/save_store_hours', { p_hours: everyDay })
  const [store] = (await call('GET', `stores?select=id&name=eq.${encodeURIComponent(name)}&order=created_at.desc&limit=1`)) as { id: string }[]
  const [grills, drinks] = (await call('POST', 'store_categories', [
    { store_id: store!.id, name: 'مشويات', position: 1 }, { store_id: store!.id, name: 'مشروبات', position: 2 },
  ])) as { id: string }[]
  const size = {
    name: 'الحجم', min_select: 1, max_select: 1,
    options: [{ name: 'صغير', price_cents: 0, is_available: true }, { name: 'كبير', price_cents: 2000, is_available: true }],
  }
  const extras = { name: 'إضافات', min_select: 0, max_select: 2, options: [{ name: 'طحينة', price_cents: 500, is_available: true }, { name: 'سلطة', price_cents: 1000, is_available: false }] }
  const kofta = await addItem(call, grills!.id, 'كفتة مشوية', 12000, { p_groups: [size, extras], p_description: 'كفتة بلدي على الفحم، ومعاها عيش وطحينة وسلطة.' })
  await addItem(call, grills!.id, 'كباب', 48000, { p_sale_unit: 'kg' })
  await addItem(call, drinks!.id, 'ليمون بالنعناع', 2500, { p_is_available: false })
  return { call, storeId: store!.id, grills: grills!.id, kofta }
}

for (const [device, viewport, phone] of [['a phone', PHONE, '+201100000030'], ['a laptop', LAPTOP, '+201100000031']] as const) {
  test(`a new merchant sets up the store on ${device}`, async ({ browser }) => {
    test.slow()
    await seedMerchant({ phone, name: `مشويات ${viewport.width}` })
    const page = await signIn(browser, phone, viewport)
    await expect(title(page, merchant.nav.orders)).toBeVisible()

    await page.getByRole('link', { name: merchant.nav.store, exact: true }).click()
    await expect(page.getByText(merchant.store.setup.title, { exact: true })).toBeVisible()
    await page.getByRole('link', { name: `${merchant.store.setup.hours}: ${common.add}`, exact: true }).click()
    const saturday = days['6']
    await page.getByRole('switch', { name: fill(merchant.store.dayOpen, { day: saturday }), exact: true }).click()
    await field(page, fill(merchant.store.opens, { day: saturday })).fill('00:00')
    await press(page, fill(merchant.store.copy, { day: saturday }))
    await press(page, common.save)
    await saved(page)

    await open(page, `${PARTNERS}/merchant/categories`)
    await press(page, merchant.categories.add)
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel(merchant.items.name, { exact: true }).fill('مشويات')
    await sheet.getByRole('button', { name: merchant.categories.add, exact: true }).click()
    await expect(sheet).toHaveCount(0)

    await open(page, `${PARTNERS}/merchant/items`)
    await press(page, merchant.items.add)
    await page.getByLabel(new RegExp(`^${merchant.items.photo}`)).setInputFiles(await makePhoto(page))
    await expect(page.getByText(ar.shared.upload.done, { exact: true })).toBeVisible()
    await field(page, merchant.items.name).fill('كفتة مشوية')
    await field(page, merchant.items.price).fill('١٢٠')
    await press(page, merchant.items.addGroup)
    await sheet.getByLabel(merchant.items.name, { exact: true }).fill('الحجم')
    await sheet.getByRole('button', { name: merchant.items.done, exact: true }).click()
    await expect(sheet).toHaveCount(0)
    await field(page, merchant.items.optionName).fill('كبير')
    await field(page, merchant.items.optionPrice).fill('20')
    await press(page, common.save)
    await saved(page)

    await page.goto(`${PARTNERS}/merchant/offers`)
    await press(page, merchant.offers.add)
    await page.getByRole('radio', { name: merchant.offers.targets.category, exact: true }).click()
    await chooseFrom(page, merchant.items.category, 'مشويات')
    await field(page, merchant.offers.percentLabel).fill('20')
    await field(page, merchant.offers.to).fill('2099-12-31')
    await expect(page.getByTestId('offer-preview')).toContainText('96')
    await press(page, common.save)
    await saved(page)

    await page.goto(`${PARTNERS}/merchant/items`)
    await expect(row(page, 'كفتة مشوية')).toContainText('96')
    await expect(row(page, 'كفتة مشوية').locator('del')).toContainText('120')
    await page.goto(`${PARTNERS}/merchant/store/details`)
    await expect(page.getByText(merchant.store.open, { exact: true })).toHaveCount(viewport === LAPTOP ? 1 : 0)
    await expect(page.getByText(merchant.store.setup.title, { exact: true })).toHaveCount(0)
  })
}

test('an order rings at once, is accepted, fails, and comes back', async ({ browser }) => {
  test.slow()
  const [phone, customer, driver] = ['+201100000032', '+201100000033', '+201100000034']
  await openStore(phone, 'سوبر ماركت الرحلة', 'supermarket')
  await seedAccount({ phone: customer, name: 'منى أحمد' })
  await seedAccount({ phone: driver, name: 'محمود سيد', role: 'driver' })
  const page = await signIn(browser, phone)
  await expect(title(page, merchant.nav.orders)).toBeVisible()
  await press(page, merchant.reception.start)
  await expect(page.getByText(merchant.reception.live, { exact: true }).filter({ visible: true })).toHaveCount(1)

  // Right after the page asked by itself, so that within eight seconds only realtime can tell it.
  await page.waitForResponse((response) => response.url().includes('/rest/v1/orders') && response.url().includes('or='), { timeout: 20_000 })
  const number = await createTestOrder(phone, customer)
  await expect(row(page, `#${number}`)).toBeVisible({ timeout: 8_000 })
  await expect(row(page, `#${number}`)).toContainText('منى أحمد')

  await row(page, `#${number}`).click()
  await expect(page.getByText(merchant.orders.driverPays, { exact: true })).toBeVisible()
  // The store has no business with it.
  await expect(page.getByText(customer.slice(3))).toHaveCount(0)
  await press(page, merchant.orders.accept)
  await press(page, merchant.orders.acceptConfirm)
  await expect(page.getByText(fill(merchant.orders.acceptedToast, { number: `#${number}` }), { exact: true })).toBeVisible()

  await moveTestOrder(number, 'driver_assigned', driver)
  await page.getByRole('radio', { name: new RegExp(`^${merchant.orders.tabs.active}`) }).click()
  await expect(row(page, `#${number}`)).toContainText(merchant.orders.state.driverComing)
  await expect(page.getByRole('link', { name: fill(merchant.orders.callDriver, { name: 'محمود سيد' }), exact: true })).toBeVisible()
  await moveTestOrder(number, 'picked_up')
  await moveTestOrder(number, 'failed')
  await expect(row(page, `#${number}`)).toContainText(merchant.orders.state.toReturn)
  await row(page, `#${number}`).click()
  await press(page, merchant.orders.returned)
  await press(page, merchant.orders.returnConfirm)
  await expect(page.getByText(merchant.orders.state.returned, { exact: true })).toBeVisible()
})

test('two devices of one store agree without a reload', async ({ browser }) => {
  test.slow()
  const [phone, customer] = ['+201100000035', '+201100000036']
  await openStore(phone, 'مشويات الجهازين')
  await seedAccount({ phone: customer, name: 'كريم عادل' })
  const [laptop, mobile] = [await signIn(browser, phone, LAPTOP), await signIn(browser, phone)]
  for (const page of [laptop, mobile]) await expect(title(page, merchant.nav.orders)).toBeVisible()
  const number = await createTestOrder(phone, customer)
  await expect(row(laptop, `#${number}`)).toBeVisible()
  await expect(row(mobile, `#${number}`)).toBeVisible()
  await row(mobile, `#${number}`).click()
  await press(mobile, merchant.orders.reject)
  await press(mobile, merchant.orders.rejectConfirm)
  await expect(row(laptop, `#${number}`)).toHaveCount(0)
  await laptop.getByRole('radio', { name: merchant.orders.tabs.done, exact: true }).click()
  await expect(row(laptop, `#${number}`)).toContainText(merchant.orders.state.rejected)
})

test('an order that arrives does not cost the merchant what they are typing', async ({ browser }) => {
  const [phone, customer] = ['+201100000037', '+201100000038']
  const { kofta } = await openStore(phone, 'مشويات التعديل')
  await seedAccount({ phone: customer, name: 'سارة محمد' })
  const page = await signIn(browser, phone, LAPTOP)
  await open(page, `${PARTNERS}/merchant/items/${kofta}`)
  await field(page, merchant.items.price).fill('135')
  // Making the window smaller neither.
  await page.setViewportSize(PHONE)
  await expect(field(page, merchant.items.price)).toHaveValue('135')
  await page.setViewportSize(LAPTOP)
  await createTestOrder(phone, customer)
  const bar = page.getByRole('region', { name: merchant.reception.newOrder, exact: true })
  await bar.getByRole('button', { name: merchant.reception.open, exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(ar.partners.dashboard.unsavedTitle)
  await press(page, ar.partners.dashboard.stay)
  await expect(field(page, merchant.items.price)).toHaveValue('135')
  await press(page, common.save)
  await saved(page)
  await bar.getByRole('button', { name: merchant.reception.open, exact: true }).click()
  await expect(page.getByText(merchant.orders.driverPays, { exact: true })).toBeVisible()
})

test('an admin stops an offer, and the merchant cannot undo it', async ({ browser }) => {
  const [phone, boss] = ['+201100000039', '+201100000040']
  const { call, storeId } = await openStore(phone, 'مشويات العروض')
  await seedAccount({ phone: boss, name: 'أدمن العروض', role: 'admin' })
  await call('POST', 'offers', {
    store_id: storeId, target: 'store', discount_type: 'percent', percent: 90, starts_at: '2026-01-01T00:00:00Z', ends_at: '2099-01-01T00:00:00Z',
  })
  const office = await signIn(browser, boss, LAPTOP)
  await open(office, `${PARTNERS}/admin/offers`)
  await row(office, 'مشويات العروض').click()
  await press(office, admin.offers.stop)
  await office.getByRole('dialog').getByRole('button', { name: admin.offers.stop, exact: true }).click()
  await expect(office.getByText(admin.offers.stopped, { exact: true })).toBeVisible()

  const page = await signIn(browser, phone)
  await open(page, `${PARTNERS}/merchant/offers`)
  await expect(row(page, '90%')).toContainText(merchant.offers.state.stopped)
  await row(page, '90%').click()
  await expect(page.getByText(merchant.offers.stoppedTitle, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: common.save, exact: true })).toHaveCount(0)
  await expect(call('DELETE', `offers?store_id=eq.${storeId}`)).rejects.toThrow('offer_stopped')
  await expect(call('PATCH', `offers?store_id=eq.${storeId}`, { is_active: true })).rejects.toThrow('offer_stopped')
})

for (const locale of ['ar', 'en'] as const) {
  test(`every page fits every screen, in ${locale === 'ar' ? 'Arabic' : 'English'}`, async ({ browser }) => {
    test.slow()
    test.setTimeout(240_000)
    const [phone, customer, driver] = locale === 'ar' ? ['+201100000041', '+201100000042', '+201100000043'] : ['+201100000044', '+201100000045', '+201100000046']
    const { call, storeId, grills, kofta } = await openStore(phone, 'مشويات التجربة', 'supermarket')
    await changeAccount(phone, { locale })
    await seedAccount({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    await seedAccount({ phone: driver, name: 'محمود سيد', role: 'driver' })
    const offers = (await call('POST', 'offers', [
      { store_id: storeId, target: 'category', category_id: grills, discount_type: 'percent', percent: 20, starts_at: '2026-01-01T00:00:00Z', ends_at: '2099-01-01T00:00:00Z', weekdays: [0, 6], daily_from: '15:00', daily_to: '18:00' },
      { store_id: storeId, target: 'order', category_id: null, discount_type: 'amount', amount_cents: 2000, min_order_cents: 20000, starts_at: '2098-01-01T00:00:00Z', ends_at: '2099-01-01T00:00:00Z' },
    ].map((offer) => ({ percent: null, amount_cents: null, min_order_cents: null, weekdays: null, daily_from: null, daily_to: null, ...offer })))) as { id: string }[]
    const numbers: number[] = []
    for (let index = 0; index < 4; index += 1) numbers.push(await createTestOrder(phone, customer))
    const [first, second, coming, back] = numbers as [number, number, number, number]
    for (const number of [coming, back]) {
      await moveTestOrder(number, 'accepted')
      await moveTestOrder(number, 'driver_assigned', driver)
    }
    await moveTestOrder(back, 'picked_up')
    await moveTestOrder(back, 'failed')
    const orders = (await call('GET', `orders?select=id,number&store_id=eq.${storeId}`)) as { id: string; number: number }[]
    const orderPath = (number: number, tab: string) => `orders/${orders.find((order) => order.number === number)!.id}?tab=${tab}`
    expect(second).toBeGreaterThan(first)

    const paths = {
      orders: 'orders', 'orders-active': 'orders?tab=active', order: orderPath(first, 'new'), 'order-driver': orderPath(coming, 'active'),
      'order-return': orderPath(back, 'active'), items: 'items', item: `items/${kofta}`, 'item-new': 'items/new', categories: 'categories',
      offers: 'offers', offer: `offers/${offers[0]!.id}`, 'offer-new': 'offers/new', store: 'store', 'store-details': 'store/details',
      'store-hours': 'store/hours', 'store-account': 'store/account',
    }
    const page = await signIn(browser, phone, LAPTOP)
    const texts = locale === 'ar' ? ar : en
    for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
      await page.setViewportSize(viewport)
      for (const [name, path] of Object.entries(paths)) {
        await page.goto(`${PARTNERS}/merchant/${path}`)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.getByRole('main')).toHaveCount(1)
        await expect(page.getByRole('status', { name: texts.shared.common.loading })).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        const problems = await page.evaluate(() => {
          const { clientWidth, scrollWidth, scrollHeight } = document.documentElement
          const found: string[] = []
          if (scrollWidth > clientWidth) found.push(`the page is ${scrollWidth - clientWidth}px wider than the screen`)
          if (clientWidth >= 1024 && scrollHeight > innerHeight) found.push(`the whole page scrolls by ${scrollHeight - innerHeight}px`)
          for (const control of document.querySelectorAll<HTMLElement>('main button, main a, main input:not([type=file]), main [role=switch]')) {
            const box = control.getBoundingClientRect()
            // Chips are in a row that scrolls sideways, and Radix keeps an input that nobody sees for each switch.
            if (box.width < 2 || control.closest('[aria-hidden=true]') || control.closest('[role=radiogroup]')) continue
            if (box.left < -1 || box.right > clientWidth + 1) found.push(`outside: ${control.getAttribute('aria-label') ?? control.textContent}`)
          }
          return found
        })
        expect.soft(problems, `${name} at ${viewport.width}`).toEqual([])
        if (viewport.width !== 360 || locale === 'en') {
          await page.screenshot({ path: fileURLToPath(new URL(`./screens/${locale}-${viewport.width}-${name}.png`, import.meta.url)), fullPage: viewport !== LAPTOP })
        }
      }
    }
  })
}
