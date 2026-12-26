import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, changeAccount, closeTestMonth, createTestOrder, en, LAPTOP, layoutProblems, listen, makePhoto, openStore, PARTNERS, PHONE, press, seedAdmin,
  seedCustomer, seedDriver, seedPhoto, signInPartner,
} from './helpers'

// The money of partners: it comes in with a photo, an order takes its fee, and Laffa pays it out.

const { driver, wallet, admin: office } = ar.partners
const idOf = async (call: Call, path: string) => ((await call('GET', `${path}&select=id`)) as { id: string }[])[0]!.id
const profileId = (call: Call, phone: string) => idOf(call, `profiles?phone=eq.${encodeURIComponent(phone)}`)
/** An amount, whatever keeps it on one line. */
const pounds = (amount: number) => new RegExp(`(^|\\D)${amount}\\sج\\.م`)
const balance = (page: Page) => page.locator('[data-balance]')
const entries = (page: Page) => page.locator('[data-entry]')
const accounts = { instapay_address: 'laffa@instapay', vodafone_cash_number: '01000000009' }

/** Takes an accepted order and brings it. */
async function bring(call: Call, id: string) {
  for (const step of ['claim_order', 'mark_picked_up', 'mark_delivered']) await call('POST', `rpc/${step}`, { p_order_id: id })
}

for (const [device, viewport, phones] of [
  ['a phone', PHONE, ['+201100000300', '+201100000301', '+201100000302', '+201100000303']],
  ['a laptop', LAPTOP, ['+201100000304', '+201100000305', '+201100000306', '+201100000307']],
] as const) {
  test(`a driver without money sends some, works, and is paid out, on ${device}`, async ({ browser }) => {
    test.slow()
    const [merchantPhone, customer, phone, boss] = phones
    const name = `سيد المحفظة ${device === 'a phone' ? 'موبايل' : 'لابتوب'}`
    const { call } = await openStore(merchantPhone, `مشويات ${name}`)
    await seedCustomer({ phone: customer, name: 'منى أحمد' })
    const asAdmin = await seedAdmin(boss)
    await asAdmin('PATCH', 'platform_settings?id=eq.true', accounts)
    const asDriver = await seedDriver({ phone, name, admin: asAdmin, freeUntil: '2026-01-01T00:00:00Z' })
    const number = await createTestOrder(merchantPhone, customer)
    const orderId = await idOf(call, `orders?number=eq.${number}`)
    await call('POST', 'rpc/accept_order', { p_order_id: orderId, p_prep_minutes: 20 })

    // No orders without the fee.
    const page = await signInPartner(browser, phone, viewport)
    const said = listen(page)
    await press(page, driver.shift.start)
    await expect(page.getByRole('heading', { name: driver.offers.lowBalance, exact: true })).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: wallet.topup, exact: true }).click()
    await expect(page.getByText(accounts.instapay_address, { exact: true })).toBeVisible()
    await page.getByLabel(wallet.amount, { exact: true }).fill('100')
    await page.getByLabel(wallet.receipt).setInputFiles(await makePhoto(page, 900, 1600))
    await expect(page.getByText(ar.shared.upload.done, { exact: true })).toBeVisible()
    await press(page, wallet.send)
    await expect(page).toHaveURL(/\/driver\/wallet$/)
    await expect(page.getByText(wallet.reviewing, { exact: true })).toBeVisible()
    await expect(balance(page)).toContainText(pounds(0))

    // An admin looks at the photo and approves it.
    const adminPage = await signInPartner(browser, boss, viewport)
    await adminPage.goto(`${PARTNERS}/admin/money/topups`)
    await adminPage.getByRole('link').filter({ hasText: name }).click()
    await expect(adminPage.getByRole('button', { name: office.money.openReceipt, exact: true })).toBeVisible()
    await adminPage.getByRole('button', { name: /^وافق على/ }).click()
    await press(adminPage, office.money.approveConfirm)
    await expect(adminPage.getByRole('link').filter({ hasText: name })).toHaveCount(0)

    // The money is there, and so are the orders.
    await page.reload()
    await expect(balance(page)).toContainText(pounds(100))
    await expect(page.getByText(wallet.reviewing, { exact: true })).toHaveCount(0)
    await page.goto(`${PARTNERS}/driver/orders?tab=offers`)
    await expect(page.getByRole('article', { name: `مشويات ${name}`, exact: true })).toBeVisible()
    await bring(asDriver, orderId)
    await page.goto(`${PARTNERS}/driver/wallet`)
    await expect(balance(page)).toContainText(pounds(97))
    await expect(entries(page).first()).toContainText(String(number))
    await expect(entries(page).first()).toContainText(pounds(3))

    // Laffa sends the driver a part of it.
    await adminPage.goto(`${PARTNERS}/admin/money/wallets/${await profileId(asDriver, phone)}`)
    await press(adminPage, office.money.payout)
    await adminPage.getByLabel(office.money.payoutAmount, { exact: true }).fill('50')
    await press(adminPage, office.money.payoutConfirm)
    await expect(adminPage.getByRole('dialog')).toHaveCount(0)
    await expect(balance(adminPage)).toContainText(pounds(47))
    await page.reload()
    await expect(balance(page)).toContainText(pounds(47))
    await expect(entries(page).first()).toContainText(ar.shared.wallet.type.payout)
    expect(said).toEqual([])
  })
}

test('a month ends, and the merchant and the admin read the same statement', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, phone, boss] = ['+201100000320', '+201100000321', '+201100000322', '+201100000323']
  const name = 'مشويات الشهر'
  const { call } = await openStore(merchantPhone, name)
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  const asAdmin = await seedAdmin(boss)
  const asDriver = await seedDriver({ phone, name: 'محمود سيد', admin: asAdmin })
  await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
  const sell = async () => {
    const id = await idOf(call, `orders?number=eq.${await createTestOrder(merchantPhone, customer)}`)
    await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
    await bring(asDriver, id)
    return ((await call('GET', `orders?id=eq.${id}&select=items_total_cents`)) as { items_total_cents: number }[])[0]!.items_total_cents
  }
  const sold = (await sell()) + (await sell())

  // So far it is only counted.
  const page = await signInPartner(browser, merchantPhone, PHONE)
  await page.goto(`${PARTNERS}/merchant/store/wallet`)
  const months = page.locator('[data-month]')
  await expect(months).toHaveCount(1)
  await expect(balance(page)).toContainText(pounds(0))

  await closeTestMonth(merchantPhone)
  await page.reload()
  await expect(months).toHaveCount(2)
  await months.nth(1).click()
  await expect(page).toHaveURL(/\/merchant\/store\/statements\/\d{4}-\d{2}$/)
  await expect(page.getByRole('list', { name: ar.partners.merchant.statements.list, exact: true }).getByRole('listitem')).toHaveCount(2)
  const [statement] = (await call('GET', 'commission_statements?select=sales_cents,commission_cents')) as { sales_cents: number; commission_cents: number }[]
  expect(statement).toEqual({ sales_cents: sold, commission_cents: Math.round(sold / 10) })
  expect(await call('GET', 'wallet_balances?select=balance_cents')).toEqual([{ balance_cents: -Math.round(sold / 10) }])
  const taken = await page.locator('dl > div').last().locator('dd').innerText()

  const adminPage = await signInPartner(browser, boss, LAPTOP)
  await adminPage.goto(`${PARTNERS}/admin/money/statements`)
  const row = adminPage.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText(taken)
  await row.getByRole('link').click()
  await expect(balance(adminPage)).toContainText(taken)
})

for (const [locale, merchantPhone, customer, driverPhone, boss] of [
  ['ar', '+201100000310', '+201100000311', '+201100000312', '+201100000313'],
  ['en', '+201100000314', '+201100000315', '+201100000316', '+201100000317'],
] as const) {
  test(`every page about money fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const words = locale === 'ar' ? ar : en
    const longName = `سوبر ماركت ومحمصة الحاج عبد العزيز ${locale}`
    const { call } = await openStore(merchantPhone, longName, 'supermarket')
    await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    const asAdmin = await seedAdmin(boss)
    await asAdmin('PATCH', 'platform_settings?id=eq.true', accounts)
    const asDriver = await seedDriver({ phone: driverPhone, name: 'محمود سيد عبد الحميد', admin: asAdmin, freeUntil: '2026-01-01T00:00:00Z' })
    const [driverId, merchantId] = [await profileId(asDriver, driverPhone), await profileId(call, merchantPhone)]

    const move = (id: string, cents: number, reason: string) =>
      asAdmin('POST', 'rpc/adjust_wallet', { p_request_id: crypto.randomUUID(), p_profile_id: id, p_amount_cents: cents, p_reason: reason })
    await move(driverId, 125_050, 'تعويض عن عطل في التطبيق يوم الجمعة بالليل')
    await move(merchantId, -1_150_000, 'فرق عمولة الشهر اللي فات')
    await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
    const orderId = await idOf(call, `orders?number=eq.${await createTestOrder(merchantPhone, customer)}`)
    await call('POST', 'rpc/accept_order', { p_order_id: orderId, p_prep_minutes: 20 })
    await bring(asDriver, orderId)
    await closeTestMonth(merchantPhone)
    const [{ month } = { month: '' }] = (await call('GET', 'commission_statements?select=month')) as { month: string }[]
    await asAdmin('POST', 'rpc/record_payout', { p_request_id: crypto.randomUUID(), p_profile_id: driverId, p_amount_cents: 30_000, p_method: 'vodafone_cash' })
    const send = async (as: Call, cents: number) =>
      (await as('POST', 'rpc/request_topup', { p_amount_cents: cents, p_method: 'instapay', p_receipt_path: await seedPhoto(as, 'topup_receipt') })) as string
    await asAdmin('POST', 'rpc/review_topup', { p_topup_id: await send(asDriver, 5000), p_approve: true })
    const waiting = await send(asDriver, 10_000)
    await asAdmin('POST', 'rpc/review_topup', { p_topup_id: await send(asDriver, 10_000), p_approve: false, p_reason: 'المبلغ في الصورة 50 مش 100. ابعتها تاني بالمبلغ الصح.' })

    await visit(browser, driverPhone, { wallet: 'driver/wallet', 'wallet-add': 'driver/wallet/add' })
    await visit(browser, merchantPhone, { store: 'merchant/store', 'store-wallet': 'merchant/store/wallet', 'store-add': 'merchant/store/wallet/add', statement: `merchant/store/statements/${month.slice(0, 7)}` })
    await visit(browser, boss, {
      statements: 'admin/money/statements', topups: 'admin/money/topups', topup: `admin/money/topups/${waiting}`, wallets: 'admin/money/wallets',
      'wallet-owing': `admin/money/wallets/${merchantId}`, more: 'admin/more', settings: 'admin/settings',
    })
    await visit(browser, boss, { move: `admin/money/wallets/${driverId}` }, (page) => press(page, words.partners.admin.money.move))
    await visit(browser, boss, { payout: `admin/money/wallets/${driverId}` }, (page) => press(page, words.partners.admin.money.payout))

    async function visit(from: Browser, phone: string, paths: Record<string, string>, prepare?: (page: Page) => Promise<void>) {
      await changeAccount(phone, { locale })
      const page = await signInPartner(from, phone, LAPTOP)
      const said = listen(page)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        for (const [name, path] of Object.entries(paths)) {
          await page.goto(`${PARTNERS}/${path}`)
          await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
          await expect(page.getByRole('main')).toHaveCount(1)
          await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
          await prepare?.(page)
          await page.evaluate(() => document.fonts.ready)
          expect.soft(await layoutProblems(page), `${name} at ${viewport.width}`).toEqual([])
          if (viewport.width !== 360 || locale === 'en') {
            await page.screenshot({ path: fileURLToPath(new URL(`./screens/money-${locale}-${viewport.width}-${name}.png`, import.meta.url)), fullPage: viewport !== LAPTOP })
          }
        }
      }
      // A page that differs from what the server sent says so here.
      expect(said).toEqual([])
      await page.context().close()
    }
  })
}
