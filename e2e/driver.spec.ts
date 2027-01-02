import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, breakable, type Call, changeAccount, createTestOrder, en, fill, LAPTOP, layoutProblems, listen, moveTestOrder, open, openStore, PARTNERS, PHONE, press, seedAdmin, seedCustomer, seedDriver,
  signInPartner, title,
} from './helpers'

// Tests of other files offer their orders in the same town, so each store here has a name of its own.

const { driver, merchant } = ar.partners

const card = (page: Page, store: string) => page.getByRole('article', { name: store, exact: true })
const row = (page: Page, number: number) => page.getByRole('main').getByRole('link').filter({ hasText: `#${number}` })
const tab = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) })
const idOf = async (call: Call, number: number) => ((await call('GET', `orders?select=id&number=eq.${number}`)) as { id: string }[])[0]!.id

/** A driver at their own device, who receives orders. */
async function onShift(browser: Browser, phone: string, viewport = PHONE) {
  const page = await signInPartner(browser, phone, viewport)
  await press(page, driver.shift.start)
  await expect(page.getByRole('switch', { name: driver.shift.switch, exact: true })).toBeChecked()
  return page
}

for (const [device, faster, slower, phones] of [
  ['a phone', PHONE, LAPTOP, ['+201100000080', '+201100000081', '+201100000082', '+201100000083', '+201100000084']],
  ['a laptop', LAPTOP, PHONE, ['+201100000085', '+201100000086', '+201100000087', '+201100000088', '+201100000089']],
] as const) {
  test(`two drivers want one order, and the faster one brings it, on ${device}`, async ({ browser }) => {
    test.slow()
    const [merchantPhone, customer, first, second, boss] = phones
    const name = `مشويات السباق ${device === 'a phone' ? 'موبايل' : 'لابتوب'}`
    const { call } = await openStore(merchantPhone, name)
    await seedCustomer({ phone: customer, name: 'منى أحمد' })
    const admin = await seedAdmin(boss)
    await seedDriver({ phone: first, name: 'محمود سيد', admin })
    await seedDriver({ phone: second, name: 'حسن علي', admin })
    const [fast, slow] = [await onShift(browser, first, faster), await onShift(browser, second, slower)]
    const said = listen(fast)

    // Right after the page asked by itself, so that within eight seconds only realtime can tell it.
    await fast.waitForResponse((response) => response.url().includes('/rest/v1/order_offers'), { timeout: 20_000 })
    const number = await createTestOrder(merchantPhone, customer)
    await call('POST', 'rpc/accept_order', { p_order_id: await idOf(call, number), p_prep_minutes: 20 })
    await expect(card(fast, name)).toBeVisible({ timeout: 8_000 })
    await expect(card(slow, name)).toBeVisible()
    await expect(slow.getByText('منى أحمد')).toHaveCount(0)

    await card(fast, name).getByRole('button', { name: driver.offers.accept, exact: true }).click()
    await press(fast, driver.offers.askConfirm)
    await expect(title(fast, `أوردر #${number}`).or(fast.getByRole('heading', { level: 2, name: `أوردر #${number}`, exact: true }))).toBeVisible()
    await expect(card(slow, name)).toHaveCount(0)
    await expect(fast.getByText('شارع الجيش').first()).toBeVisible()

    await press(fast, driver.orders.pickUp)
    await press(fast, driver.orders.pickUpConfirm)
    await expect(fast.getByText(driver.orders.state.toCustomer, { exact: true }).first()).toBeVisible()
    await press(fast, driver.orders.deliver)
    await press(fast, driver.orders.deliverConfirm)
    await expect(fast).toHaveURL(/\/driver\/orders\?tab=mine$/)
    await expect(fast.getByText(driver.orders.emptyMine, { exact: true })).toBeVisible()
    await tab(fast, driver.orders.tabs.done).click()
    await expect(row(fast, number)).toContainText(driver.orders.state.delivered)
    await row(fast, number).click()
    await expect(fast.getByText(driver.orders.collected, { exact: true })).toBeVisible()
    // What the driver had to know is gone.
    await expect(fast.getByText('منى أحمد')).toHaveCount(0)
    expect(await call('GET', `orders?select=status,driver_phone&number=eq.${number}`)).toEqual([{ status: 'delivered', driver_phone: null }])
    expect(said).toEqual([])
  })
}

test('the customer does not take it, and the store gives the money back', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, phone, boss] = ['+201100000090', '+201100000091', '+201100000092', '+201100000093']
  const name = 'سوبر ماركت المرتجع'
  const { call } = await openStore(merchantPhone, name, 'supermarket')
  await seedCustomer({ phone: customer, name: 'كريم عادل' })
  const asDriver = await seedDriver({ phone, name: 'محمود سيد', admin: await seedAdmin(boss) })
  const number = await createTestOrder(merchantPhone, customer)
  await call('POST', 'rpc/accept_order', { p_order_id: await idOf(call, number), p_prep_minutes: 20 })
  const page = await onShift(browser, phone)
  await card(page, name).getByRole('button', { name: driver.offers.accept, exact: true }).click()
  await press(page, driver.offers.askConfirm)
  await press(page, driver.orders.pickUp)
  await press(page, driver.orders.pickUpConfirm)
  await press(page, driver.orders.fail)
  await press(page, driver.orders.failConfirm)
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText(ar.shared.errors.failure_required)
  await sheet.getByRole('radio', { name: merchant.orders.failure.absent, exact: true }).click()
  await press(page, driver.orders.failConfirm)
  await expect(page.getByText(driver.orders.returnBody, { exact: true })).toBeVisible()
  await expect(page.getByText('كريم عادل')).toHaveCount(0)

  const store = await signInPartner(browser, merchantPhone, LAPTOP)
  await store.goto(`${PARTNERS}/merchant/orders?tab=active`)
  await row(store, number).click()
  // The store can still call the driver.
  await expect(store.getByRole('link', { name: fill(merchant.orders.callDriver, { name: 'محمود سيد' }), exact: true }).first()).toBeVisible()
  await press(store, merchant.orders.returned)
  await press(store, merchant.orders.returnConfirm)
  await expect(page.getByText(driver.orders.returnBody, { exact: true })).toHaveCount(0)
  await expect(page.getByText(driver.orders.storeRepaid, { exact: true })).toBeVisible()
  expect(await asDriver('GET', 'wallet_entries?select=id')).toEqual([])
})

for (const [locale, merchantPhone, customer, busy, free, boss] of [
  ['ar', '+201100000094', '+201100000095', '+201100000096', '+201100000097', '+201100000098'],
  ['en', '+201100000099', '+201100000100', '+201100000101', '+201100000102', '+201100000103'],
] as const) {
  test(`every page of a driver fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const { call } = await openStore(merchantPhone, `سوبر ماركت ومأكولات الحاج عبد العزيز الأصلية ${locale}`, 'supermarket')
    await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    const admin = await seedAdmin(boss)
    const asBusy = await seedDriver({ phone: busy, name: 'محمود سيد عبد الحميد', admin })
    await seedDriver({ phone: free, name: 'حسن علي', admin })
    await asBusy('PATCH', 'drivers?is_available=eq.false', { is_available: true })

    const add = async () => {
      const number = await createTestOrder(merchantPhone, customer)
      const id = await idOf(call, number)
      await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
      return { number, id }
    }
    const steps = {
      pickedUp: ['mark_picked_up'], delivered: ['mark_picked_up', 'mark_delivered'], back: ['mark_picked_up', 'mark_failed'], cancelled: [], toStore: [],
    }
    const ids: Record<string, string> = {}
    for (const name of ['delivered', 'back', 'cancelled', 'pickedUp', 'toStore'] as const) {
      const { number, id } = await add()
      await asBusy('POST', 'rpc/claim_order', { p_order_id: id })
      for (const step of steps[name]) await asBusy('POST', `rpc/${step}`, { p_order_id: id, ...(step === 'mark_failed' && { p_failure: 'absent' }) })
      if (name === 'cancelled') await moveTestOrder(number, 'cancelled')
      ids[name] = id
    }
    await add()

    const words = locale === 'ar' ? ar : en
    const visit = async (phone: string, prefix: string, paths: Record<string, string>, prepare?: (page: Page) => Promise<void>) => {
      await changeAccount(phone, { locale })
      const page = await signInPartner(browser, phone, LAPTOP)
      const said = listen(page)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        for (const [name, path] of Object.entries(paths)) {
          await page.goto(`${PARTNERS}/driver/${path}`)
          await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
          await expect(page.getByRole('main')).toHaveCount(1)
          await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
          await prepare?.(page)
          await page.evaluate(() => document.fonts.ready)
          const problems = await layoutProblems(page)
          expect.soft(problems, `${prefix}${name} at ${viewport.width}`).toEqual([])
          if (viewport.width !== 360 || locale === 'en') {
            await page.screenshot({ path: fileURLToPath(new URL(`./screens/driver-${locale}-${viewport.width}-${prefix}${name}.png`, import.meta.url)), fullPage: viewport !== LAPTOP })
          }
        }
      }
      // A page that differs from what the server sent says so here.
      expect(said).toEqual([])
      return page
    }
    const page = await visit(free, '', { account: 'account', off: 'orders' })
    await press(page, words.partners.driver.shift.start)
    await expect(page.getByRole('switch')).toBeChecked()
    await page.close()
    await visit(free, '', { offers: 'orders' })
    await visit(free, '', { ask: 'orders' }, async (open) => {
      await open.getByRole('button', { name: words.partners.driver.offers.accept, exact: true }).first().click()
      await expect(open.getByRole('dialog')).toBeVisible()
    })
    await visit(busy, '', {
      full: 'orders?tab=offers', mine: 'orders?tab=mine', done: 'orders?tab=done', 'to-store': `orders/${ids.toStore}?tab=mine`,
      'to-customer': `orders/${ids.pickedUp}?tab=mine`, back: `orders/${ids.back}?tab=mine`, delivered: `orders/${ids.delivered}?tab=done`,
      cancelled: `orders/${ids.cancelled}?tab=done`,
    })
  })
}

test('a driver whose connection was gone sees what came meanwhile', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, phone, boss] = ['+201100000696', '+201100000697', '+201100000698', '+201100000699']
  const name = 'مشويات الشبكة'
  const { call } = await openStore(merchantPhone, name)
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  await seedDriver({ phone, name: 'محمود سيد', admin: await seedAdmin(boss) })
  const page = await onShift(browser, phone)
  const connection = await breakable(page)
  await open(page, `${PARTNERS}/driver/orders`)
  await connection.cut()
  const warning = page.getByRole('alert').filter({ hasText: merchant.reception.offlineTitle })
  await expect(warning).toBeVisible({ timeout: 40_000 })
  const number = await createTestOrder(merchantPhone, customer)
  await call('POST', 'rpc/accept_order', { p_order_id: await idOf(call, number), p_prep_minutes: 20 })
  await expect(card(page, name)).toHaveCount(0)
  await connection.mend()
  await expect(card(page, name)).toBeVisible({ timeout: 40_000 })
  await expect(warning).toHaveCount(0)
})
