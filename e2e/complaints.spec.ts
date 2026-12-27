import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, changeAccount, createTestOrder, en, enterPassword, enterPhone, field, fill, LAPTOP, layoutProblems, listen, open, openStore, PARTNERS, PHONE,
  placeOf, press, seedAdmin, seedCustomer, seedDriver, seedPhoto, signInPartner, WEB,
} from './helpers'

// Something went wrong with an order, and an admin makes it right: for the customer, for the driver, and with the store.

const { admin, driver: driving } = ar.partners
const pounds = (amount: string) => new RegExp(`(^|\\D)${amount}\\sج\\.م`)
const starting = (text: string) => new RegExp(`^${text.split('{{')[0]!.trim()}`)
const idOf = async (call: Call, path: string) => ((await call('GET', `${path}&select=id`)) as { id: string }[])[0]!.id
const answerOf = (page: Page) => page.getByRole('textbox').first()

/** Two stores, a customer, a driver and an admin. The first store is a restaurant, and the second one takes items back. */
async function openTown([kitchen, shop, customer, driver, boss]: readonly string[], name: string) {
  const first = await openStore(kitchen!, `مشويات ${name}`)
  const second = await openStore(shop!, `سوبر ماركت ${name}`, 'supermarket')
  const mine = await seedCustomer({ phone: customer!, name: 'منى أحمد' })
  const asAdmin = await seedAdmin(boss!)
  const asDriver = await seedDriver({ phone: driver!, name: 'محمود سيد', admin: asAdmin })
  await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
  /** An order that the driver took to the door. */
  async function bring(merchant: Call, phone: string, end: 'delivered' | 'failed') {
    const id = await idOf(merchant, `orders?number=eq.${await createTestOrder(phone, customer!)}`)
    await merchant('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
    for (const step of ['claim_order', 'mark_picked_up']) await asDriver('POST', `rpc/${step}`, { p_order_id: id })
    if (end === 'delivered') await asDriver('POST', 'rpc/mark_delivered', { p_order_id: id })
    else await asDriver('POST', 'rpc/mark_failed', { p_order_id: id, p_failure: 'refused' })
    return id
  }
  const complain = async (orderId: string, kind: string, text: string, photos = 0) =>
    (await mine('POST', 'rpc/open_complaint', {
      p_order_id: orderId, p_kind: kind, p_description: text, p_photos: await Promise.all(Array.from({ length: photos }, () => seedPhoto(mine, 'complaint_photo'))),
    })) as string
  return {
    kitchen: first.call, shop: second.call, mine, asDriver, asAdmin, complain,
    deliver: () => bring(first.call, kitchen!, 'delivered'),
    fail: () => bring(second.call, shop!, 'failed'),
  }
}

async function signInCustomer(browser: Browser, call: Call, phone: string, viewport = PHONE) {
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

test('a customer gets an answer and their money back, and the store pays it', async ({ browser }) => {
  test.slow()
  const phones = ['+201100000362', '+201100000363', '+201100000364', '+201100000365', '+201100000366'] as const
  const town = await openTown(phones, 'الشكوى')
  const orderId = await town.deliver()
  const id = await town.complain(orderId, 'missing_item', 'ليمون بالنعناع مجاش في الطلب', 2)

  const page = await signInPartner(browser, phones[4], LAPTOP)
  await open(page, `${PARTNERS}/admin/complaints`)
  await page.getByRole('main').locator(`a[href*="${id}"]`).click()
  await expect(page.getByRole('button', { name: fill(admin.complaints.openPhoto, { index: 2 }), exact: true })).toBeVisible()
  await answerOf(page).fill('عندك حق، ورجعنالك تمن الليمون. آسفين على اللي حصل.')
  await page.getByLabel(admin.complaints.refund).fill('25')
  await page.getByRole('switch', { name: admin.complaints.charge, exact: true }).click()
  await page.getByRole('button', { name: starting(admin.complaints.sendRefund) }).click()
  await expect(page.getByText(admin.complaints.answered, { exact: true })).toBeVisible()

  const customer = await signInCustomer(browser, town.kitchen, phones[2])
  await open(customer.page, `${WEB}/orders/${orderId}`)
  await expect(customer.page.getByText('ورجعنالك تمن الليمون', { exact: false })).toBeVisible()
  await open(customer.page, `${WEB}/account/wallet`)
  await expect(customer.page.locator('[data-balance]')).toContainText(pounds('25'))
  expect(customer.said).toEqual([])

  // The store reads what it paid, and nothing of what was written.
  const store = await signInPartner(browser, phones[0], PHONE)
  await open(store, `${PARTNERS}/merchant/store/wallet`)
  await expect(store.locator('[data-entry]')).toHaveCount(1)
  await expect(store.locator('[data-entry]')).toContainText(starting(ar.shared.wallet.type.store_refund).source.slice(1))
  await expect(store.locator('[data-entry]')).toContainText(pounds('25'))
  expect(await town.kitchen('GET', 'complaints?select=id')).toEqual([])
})

test('a driver whom a store did not repay gets it from Laffa', async ({ browser }) => {
  test.slow()
  const phones = ['+201100000367', '+201100000368', '+201100000369', '+201100000370', '+201100000371'] as const
  const town = await openTown(phones, 'المرتجع')
  const orderId = await town.fail()
  const { orders } = driving

  const bike = await signInPartner(browser, phones[3])
  await open(bike, `${PARTNERS}/driver/orders/${orderId}`)
  await press(bike, orders.report)
  await field(bike, orders.reportWhat).fill('المحل استلم الأصناف ومش راضي يرجّع الفلوس')
  await press(bike, orders.reportSend)
  await expect(bike.getByText(orders.reviewing, { exact: true })).toBeVisible()

  const id = await idOf(town.asDriver, 'complaints?status=eq.open')
  const page = await signInPartner(browser, phones[4])
  await open(page, `${PARTNERS}/admin/complaints/${id}`)
  await answerOf(page).fill('رجعنالك فلوسك في محفظتك، وكلمنا المحل.')
  await page.getByRole('switch', { name: starting(admin.complaints.repay) }).click()
  await page.getByRole('button', { name: starting(admin.complaints.sendRepay) }).click()
  await expect(page.getByText(admin.complaints.answered, { exact: true })).toBeVisible()

  // The order left the list of the driver by itself.
  await expect(bike.getByText(orders.laffaRepays, { exact: true })).toBeVisible()
  await expect(bike.getByText('رجعنالك فلوسك', { exact: false })).toBeVisible()
  const [order] = (await town.asDriver('GET', `orders?id=eq.${orderId}&select=returned_at,items_total_cents`)) as { returned_at: string | null; items_total_cents: number }[]
  expect(order!.returned_at).not.toBeNull()
  expect(await town.asDriver('GET', 'wallet_balances?select=balance_cents')).toEqual([{ balance_cents: order!.items_total_cents }])
})

for (const [locale, phones] of [
  ['ar', ['+201100000372', '+201100000373', '+201100000374', '+201100000375', '+201100000376']],
  ['en', ['+201100000377', '+201100000378', '+201100000379', '+201100000380', '+201100000381']],
] as const) {
  test(`every page about a complaint fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(300_000)
    const words = locale === 'ar' ? ar : en
    const town = await openTown(phones, `الشاشات ${locale}`)
    const answer = (complaint: string, accept: boolean, cents: number, charge = false) =>
      town.asAdmin('POST', 'rpc/resolve_complaint', {
        p_complaint_id: complaint, p_accept: accept, p_answer: 'راجعنا الطلب مع المحل، ورجعنالك المبلغ في محفظتك. آسفين على اللي حصل.', p_refund_cents: cents, p_charge_store: charge,
      })
    const text = 'ليمون بالنعناع مجاش في الطلب، والعلبة كانت مفتوحة. '
    const done = await town.complain(await town.deliver(), 'quality', text)
    await answer(done, true, 2500, true)
    const waiting = await town.complain(await town.deliver(), 'missing_item', text.repeat(3), 3)
    const back = await town.fail()
    const report = async (what: string) => (await town.asDriver('POST', 'rpc/report_unpaid_return', { p_order_id: back, p_description: what })) as string
    await answer(await report('المحل مش بيرد'), false, 0)
    const unpaid = await report('المحل استلم الأصناف ومش راضي يرجّع الفلوس')
    const customerId = await idOf(town.mine, 'profiles?role=eq.customer')

    async function visit(phone: string, pages: Record<string, readonly [path: string, prepare?: (page: Page) => Promise<unknown>]>) {
      await changeAccount(phone, { locale })
      const page = await signInPartner(browser, phone, LAPTOP)
      const said = listen(page)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        for (const [name, [path, prepare]] of Object.entries(pages)) {
          await open(page, `${PARTNERS}/${path}`)
          await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
          await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
          await prepare?.(page)
          await page.evaluate(() => document.fonts.ready)
          expect.soft(await layoutProblems(page), `${name} at ${viewport.width}`).toEqual([])
          const file = fileURLToPath(new URL(`./screens/complaint-${locale}-${viewport.width}-${name}.png`, import.meta.url))
          await page.screenshot({ path: file, fullPage: viewport !== LAPTOP })
        }
      }
      expect(said).toEqual([])
      await page.context().close()
    }
    const { complaints } = words.partners.admin
    await visit(phones[4], {
      list: ['admin/complaints'],
      done: ['admin/complaints?tab=done'],
      customer: [`admin/complaints/${waiting}`, async (page) => {
        await answerOf(page).fill('عندك حق، ورجعنالك تمن الليمون.')
        await page.getByLabel(complaints.refund).fill('25')
        await expect(page.getByRole('switch', { name: complaints.charge, exact: true })).toBeVisible()
      }],
      answered: [`admin/complaints/${done}?tab=done`],
      driver: [`admin/complaints/${unpaid}`, (page) => page.getByRole('switch', { name: starting(complaints.repay) }).click()],
      reject: [`admin/complaints/${unpaid}`, async (page) => {
        await answerOf(page).fill('المحل رجّع الفلوس')
        await press(page, complaints.reject)
        await expect(page.getByRole('dialog')).toBeVisible()
      }],
      person: [`admin/customers/${customerId}`],
      more: ['admin/more'],
    })
    await visit(phones[3], {
      'driver-back': [`driver/orders/${back}`, (page) => expect(page.getByText(words.partners.driver.orders.reviewing, { exact: true })).toBeVisible()],
    })
    // Without the open one, the driver may write again.
    await answer(unpaid, false, 0)
    await visit(phones[3], { 'driver-report': [`driver/orders/${back}`, (page) => press(page, words.partners.driver.orders.report)] })
  })
}
