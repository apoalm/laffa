import { fileURLToPath } from 'node:url'

import { expect, type Page, test } from '@playwright/test'

import { ar, discount, en, fill, follow, LAPTOP, listen, open, openStore, PHONE, placeOf, press, title, WEB } from './helpers'

// A guest finds a store and fills a cart. The prices come from the database, and are worked out by hand here.

const { web, shared } = ar

const row = (page: Page, label: string) => page.getByRole('main').locator('dl > div').filter({ has: page.getByText(label, { exact: true }) })

for (const [device, viewport, phone] of [['a phone', PHONE, '+201100000050'], ['a laptop', LAPTOP, '+201100000051']] as const) {
  test(`a guest fills a cart on ${device}`, async ({ page }) => {
    test.slow()
    const name = `مشويات السلة ${viewport.width}`
    const { call, storeId } = await openStore(phone, name)
    await call('POST', 'offers', discount(storeId, {}))
    await call('POST', 'offers', discount(storeId, { target: 'order', discount_type: 'amount', percent: null, amount_cents: 2000, min_order_cents: 30000 }))
    await page.setViewportSize(viewport)
    const said = listen(page)

    await open(page, `${WEB}/`)
    await expect(title(page, shared.auth.welcome.title)).toBeVisible()
    // Another test may have added a governorate, and then none is chosen.
    await page.getByRole('radio', { name: 'أسيوط', exact: true }).click()
    await page.getByRole('radio', { name: 'القوصية', exact: true }).click()
    await press(page, web.place.go)
    await expect(page).toHaveURL(`${WEB}/`)

    await page.getByRole('button', { name: web.place.pickZone }).click()
    await page.getByRole('dialog').getByRole('radio', { name: 'الحمراء' }).click()
    await expect(page.getByRole('button', { name: 'القوصية · الحمراء' })).toBeVisible()

    await follow(page, 'مطاعم')
    await expect(title(page, 'مطاعم')).toBeVisible()
    await page.getByRole('main').getByRole('link').filter({ hasText: name }).click()
    await expect(title(page, name)).toBeVisible()

    // 120 less 20% is 96, and the large size is 20 more at its full price.
    await press(page, fill(web.item.addNamed, { name: 'كفتة مشوية' }))
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('radio', { name: 'كبير' }).click()
    await sheet.getByRole('button', { name: fill(web.item.more, { name: 'كفتة مشوية' }), exact: true }).click()
    await sheet.getByRole('button', { name: /232/ }).click()
    await expect(sheet).toHaveCount(0)
    // A quarter of a kilo of 480 less 20%.
    await press(page, fill(web.item.addNamed, { name: 'كباب' }))
    await expect(page.getByText(fill(web.item.added, { name: 'كباب' }), { exact: true })).toBeVisible()

    await page.goto(`${WEB}/cart`)
    await expect(title(page, web.cart.title)).toBeVisible()
    await expect(row(page, web.cart.items)).toContainText('400')
    await expect(row(page, web.cart.itemDiscounts)).toContainText('72')
    await expect(row(page, web.cart.orderDiscount)).toContainText('20')
    await expect(row(page, fill(web.cart.deliveryTo, { zone: 'الحمراء' }))).toContainText('15')
    await expect(row(page, web.cart.total)).toContainText('323')
    await expect(page.getByText(/خدت خصم/)).toBeVisible()

    await page.reload()
    await expect(row(page, web.cart.total)).toContainText('323')

    // It sells out while the cart is open.
    await call('PATCH', `products?store_id=eq.${storeId}&name=eq.${encodeURIComponent('كباب')}`, { is_available: false })
    await page.reload()
    await expect(page.getByText(fill(web.cart.soldOut, { name: 'كباب' }), { exact: true })).toBeVisible()
    await press(page, web.cart.removeItem)
    await expect(row(page, web.cart.total)).toContainText('247')
    expect(said).toEqual([])
  })
}

test('the server sends a store with its menu, and says when there is none', async ({ request }) => {
  const { call, storeId } = await openStore('+201100000052', 'مشويات من السيرفر')
  const store = await request.get(`${WEB}/stores/${storeId}`)
  const html = await store.text()
  expect(store.status()).toBe(200)
  expect(html).toContain('<title>مشويات من السيرفر')
  expect(html).toContain('كفتة مشوية')

  expect((await request.get(`${WEB}/stores/00000000-0000-4000-9000-00000000dead`)).status()).toBe(404)
  const headers = { cookie: `laffa_place=${await placeOf(call)}` }
  expect((await request.get(`${WEB}/sections/nothing`, { headers })).status()).toBe(404)
  expect(await (await request.get(`${WEB}/sections/restaurants`, { headers })).text()).toContain('مشويات من السيرفر')

  // A category that the merchant hid never leaves the database.
  await call('PATCH', `store_categories?store_id=eq.${storeId}&name=eq.${encodeURIComponent('مشويات')}`, { is_hidden: true })
  expect(await (await request.get(`${WEB}/stores/${storeId}`)).text()).not.toContain('كفتة مشوية')
})

for (const [locale, phone] of [['ar', '+201100000053'], ['en', '+201100000054']] as const) {
  test(`every page of the shop fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const name = `مشويات ومأكولات الحاج عبد العزيز الأصلية ${locale}`
    const { call, storeId, kofta } = await openStore(phone, name)
    await call('POST', 'offers', discount(storeId, {}))
    const context = await browser.newContext({ viewport: LAPTOP })
    await context.addCookies([
      { name: 'laffa_locale', value: locale, url: WEB }, { name: 'laffa_place', value: await placeOf(call), url: WEB },
    ])
    const page = await context.newPage()
    const said = listen(page)
    const texts = locale === 'ar' ? ar : en

    // Something in the cart, so that its page is full and its bar is there.
    await open(page, `${WEB}/stores/${storeId}`)
    await press(page, fill(texts.web.item.addNamed, { name: 'كباب' }))

    const paths = {
      home: '', town: 'town', section: 'sections/restaurants', search: `search?q=${encodeURIComponent('كفتة')}`, 'search-empty': 'search',
      store: `stores/${storeId}`, item: `stores/${storeId}?item=${kofta}`, reviews: `stores/${storeId}/reviews`, gone: 'stores/nothing', cart: 'cart',
      orders: 'orders', account: 'account',
    }
    for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
      await page.setViewportSize(viewport)
      for (const [screen, path] of Object.entries(paths)) {
        await page.goto(`${WEB}/${path}`)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        // An open item hides the page behind it from screen readers.
        await expect(page.locator('main')).toHaveCount(1)
        await expect(page.getByRole('status', { name: texts.shared.common.loading })).toHaveCount(0)
        await page.evaluate(() => document.fonts.ready)
        const wider = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect.soft(wider, `${screen} at ${viewport.width}`).toBe(0)
        if (viewport.width !== 360 || locale === 'en') {
          await page.screenshot({ path: fileURLToPath(new URL(`./screens/shop-${locale}-${viewport.width}-${screen}.png`, import.meta.url)) })
        }
      }
    }
    // A page that differs from what the server sent says so here.
    expect(said).toEqual([])
    await context.close()
  })
}

test('an item of another store asks before it empties the cart', async ({ page }) => {
  const [first, second] = [await openStore('+201100000660', 'مشويات الأولى'), await openStore('+201100000661', 'مشويات التانية')]
  await page.context().addCookies([{ name: 'laffa_place', value: await placeOf(first.call), url: WEB }])
  const add = async (storeId: string) => {
    await open(page, `${WEB}/stores/${storeId}`)
    await press(page, fill(web.item.addNamed, { name: 'كباب' }))
  }
  const cartIsOf = async (name: string, other: string) => {
    await open(page, `${WEB}/cart`)
    await expect(page.getByRole('main')).toContainText(name)
    await expect(page.getByRole('main')).not.toContainText(other)
  }
  const question = page.getByRole('alertdialog').or(page.getByRole('dialog')).filter({ hasText: web.cart.otherTitle })
  await add(first.storeId)
  await expect(page.getByText(fill(web.item.added, { name: 'كباب' }), { exact: true })).toBeVisible()
  await expect(question).toHaveCount(0)

  await add(second.storeId)
  await expect(question).toContainText('مشويات الأولى')
  await press(page, web.cart.otherNo)
  await expect(question).toHaveCount(0)
  await cartIsOf('مشويات الأولى', 'مشويات التانية')

  await add(second.storeId)
  await press(page, web.cart.otherYes)
  await expect(question).toHaveCount(0)
  await cartIsOf('مشويات التانية', 'مشويات الأولى')
  await expect(page.getByRole('button', { name: fill(web.item.more, { name: 'كباب' }), exact: true })).toHaveCount(1)
})
