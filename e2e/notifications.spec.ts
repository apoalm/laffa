import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, bell, type Call, changeAccount, createTestOrder, customerAt, en, enterPassword, enterPhone, field, LAPTOP, layoutProblems, listen, open, openCounted, openStore, PARTNERS, PHONE, press,
  seedAdmin, seedCraftsman, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// What happened, under the bell of both sites, for somebody whose device gets no notifications. And the language, which
// stood in the place of the bell before.

const { common } = ar.shared
const idOf = async (call: Call, number: number) => ((await call('GET', `orders?select=id&number=eq.${number}`)) as { id: string }[])[0]!.id
const panel = (page: Page, words = ar) => page.getByRole('dialog', { name: words.shared.common.notifications, exact: true })

test('a customer finds under the bell what happened, and has read it once they looked', async ({ browser }) => {
  test.slow()
  const [merchantPhone, phone] = ['+201100000520', '+201100000521']
  const { call } = await openStore(merchantPhone, 'مشويات الجرس')
  const mine = await seedCustomer({ phone, name: 'منى أحمد' })
  const order = async () => idOf(mine, await createTestOrder(merchantPhone, phone))
  const accept = (id: string) => call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
  const page = await customerAt(browser, call, phone)
  const said = listen(page)
  await expect(bell(page)).toBeVisible()

  const first = await order()
  await accept(first)
  await open(page, WEB)
  await bell(page, 1).click()
  const line = panel(page).getByRole('button', { name: /المحل قبل طلبك/ })
  await expect(line).toContainText('جاهز خلال 20 دقيقة')
  await expect(line).toContainText(ar.shared.notifications.new)
  await expect(page.getByRole('button', { name: common.notifications, exact: true })).toBeVisible()
  await line.click()
  await expect(page).toHaveURL(new RegExp(`/orders/${first}$`))
  await expect(panel(page)).toBeHidden()

  // Whoever looks at the order itself has read about it too.
  const second = await order()
  await accept(second)
  const isRead = page.waitForResponse(/rpc\/read_notifications/)
  await open(page, `${WEB}/orders/${second}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(ar.web.order.title)
  await isRead
  await openCounted(page, WEB)
  await expect(bell(page)).toBeVisible()

  // A phone has a page for it.
  await call('POST', 'rpc/reject_order', { p_order_id: await order(), p_reason: 'الكفتة خلصت' })
  await page.setViewportSize(PHONE)
  await open(page, WEB)
  await bell(page, 1).click()
  await expect(title(page, common.notifications)).toBeVisible()
  await expect(page).toHaveURL(/\/notifications$/)
  const lines = page.getByRole('main').getByRole('listitem')
  await expect(lines).toHaveCount(3)
  await expect(lines.first()).toContainText('المحل اعتذر')
  // The reason is in the order, and not here.
  await expect(page.getByText('الكفتة خلصت')).toHaveCount(0)
  await press(page, common.back)
  await expect(page).toHaveURL(`${WEB}/`)
  await openCounted(page, WEB)
  await expect(bell(page)).toBeVisible()
  expect(said).toEqual([])
})

test('a store looks under the bell while it writes, and loses nothing', async ({ browser }) => {
  const [merchantPhone, phone] = ['+201100000522', '+201100000523']
  await openStore(merchantPhone, 'مشويات الكتابة')
  await seedCustomer({ phone, name: 'منى أحمد' })
  const page = await signInPartner(browser, merchantPhone, LAPTOP)
  await createTestOrder(merchantPhone, phone)
  const { application, dashboard } = ar.partners
  await open(page, `${PARTNERS}/merchant/store/details`)
  const address = field(page, application.place.address)
  await address.fill('شارع النيل 7')
  await bell(page, 1).click()
  await panel(page).getByRole('button', { name: /أوردر جديد/ }).click()
  const sheet = page.getByRole('dialog', { name: dashboard.unsavedTitle, exact: true })
  await sheet.getByRole('button', { name: dashboard.stay, exact: true }).click()
  await expect(page).toHaveURL(/\/store\/details$/)
  await expect(address).toHaveValue('شارع النيل 7')
  await bell(page).click()
  await page.setViewportSize(PHONE)
  await expect(panel(page)).toBeHidden()
  await expect(address).toHaveValue('شارع النيل 7')
})

test('the next person on a device finds nothing of the last one', async ({ browser }) => {
  const [merchantPhone, first, second] = ['+201100000524', '+201100000525', '+201100000526']
  const { call } = await openStore(merchantPhone, 'مشويات الجهاز')
  const mine = await seedCustomer({ phone: first, name: 'منى أحمد' })
  await seedCustomer({ phone: second, name: 'سارة علي' })
  await call('POST', 'rpc/accept_order', { p_order_id: await idOf(mine, await createTestOrder(merchantPhone, first)), p_prep_minutes: 20 })
  const page = await customerAt(browser, call, first)
  await expect(bell(page, 1)).toBeVisible()
  await open(page, `${WEB}/account`)
  await press(page, ar.shared.account.signOut)
  await expect(bell(page, 1)).toHaveCount(0)
  await expect(bell(page)).toHaveCount(0)
  await open(page, `${WEB}/login`)
  await enterPhone(page, second)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  await bell(page).click()
  await expect(panel(page).getByText(ar.shared.notifications.empty, { exact: true })).toBeVisible()
})

/** A store with two orders, its customer, a driver who got one of them, a craftsman, and an admin. */
async function seedTown([merchantPhone, customerPhone, driverPhone, craftsmanPhone, boss]: readonly [string, string, string, string, string], store: string) {
  const { call } = await openStore(merchantPhone, store)
  const mine = await seedCustomer({ phone: customerPhone, name: 'عبد الرحمن محمد عبد العزيز' })
  const admin = await seedAdmin(boss)
  await seedDriver({ phone: driverPhone, name: 'محمود سيد عبد الحميد', admin })
  // An admin approves this one, which is the first thing under their bell.
  await seedCraftsman({ phone: craftsmanPhone, name: 'محمد عبد الرحيم', admin, trades: ['plumber'] })
  const order = async () => idOf(mine, await createTestOrder(merchantPhone, customerPhone))
  return { call, admin, order }
}

test('every partner changes the language on their own page', async ({ browser }) => {
  test.setTimeout(150_000)
  const phones = ['+201100000527', '+201100000528', '+201100000529', '+201100000530', '+201100000531'] as const
  await seedTown(phones, 'مشويات اللغة')
  const [merchantPhone, , driverPhone, craftsmanPhone, boss] = phones
  for (const [phone, path] of [[merchantPhone, 'merchant/store/account'], [driverPhone, 'driver/account'], [craftsmanPhone, 'craftsman/account'], [boss, 'admin/settings']] as const) {
    const page = await signInPartner(browser, phone)
    await open(page, `${PARTNERS}/${path}`)
    await page.getByRole('main').getByRole('button', { name: new RegExp(`^${common.language}`) }).click()
    await expect(page.locator('html'), path).toHaveAttribute('dir', 'ltr')
    await page.reload()
    await expect(page.locator('html'), path).toHaveAttribute('dir', 'ltr')
    await expect(page.getByRole('main').getByRole('button', { name: new RegExp(`^${en.shared.common.language}`) })).toContainText('English')
    await page.context().close()
  }
})

for (const [locale, phones] of [
  ['ar', ['+201100000532', '+201100000533', '+201100000534', '+201100000535', '+201100000536']],
  ['en', ['+201100000537', '+201100000538', '+201100000539', '+201100000540', '+201100000541']],
] as const) {
  test(`the bell and its list fit every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const words = locale === 'ar' ? ar : en
    const { shared } = words
    const { call, admin, order } = await seedTown(phones, `مشويات ومأكولات الحاج عبد العزيز ${locale}`)
    const [merchantPhone, customerPhone, driverPhone, craftsmanPhone, boss] = phones
    const [first, second] = [await order(), await order()]
    await call('POST', 'rpc/accept_order', { p_order_id: first, p_prep_minutes: 20 })
    await call('POST', 'rpc/reject_order', { p_order_id: second, p_reason: 'الكفتة خلصت' })
    const [driver] = (await admin('GET', `profiles?select=id&phone=eq.${encodeURIComponent(driverPhone)}`)) as { id: string }[]
    await admin('POST', 'rpc/assign_order', { p_order_id: first, p_driver_id: driver!.id })
    for (const one of phones) await changeAccount(one, { locale })

    /** The list on each screen with everything still new, and the page that has the language. */
    const shoot = async (who: string, page: Page, { home, list, account, lines }: { home: string; list: string; account: string; lines: number }) => {
      const said = listen(page)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      // Nothing counts as read, or only the first screen would show what is new.
      await page.route('**/rpc/read_notifications', (route) => route.fulfill({ status: 204 }))
      const take = async (name: string) => {
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await page.evaluate(() => document.fonts.ready)
        const { width } = page.viewportSize()!
        // A page for customers may be longer than a laptop.
        const problems = (await layoutProblems(page)).filter((text) => who !== 'customer' || !text.startsWith('the whole page'))
        expect.soft(problems, `${who} ${name} at ${width}`).toEqual([])
        await page.screenshot({ path: fileURLToPath(new URL(`./screens/notifications-${locale}-${width}-${who}-${name}.png`, import.meta.url)), fullPage: width < 1024 })
      }
      const isThere = (part: ReturnType<Page['locator']>) => (lines > 0 ? expect(part.getByRole('listitem')).toHaveCount(lines) : expect(part.getByText(shared.notifications.empty, { exact: true })).toBeVisible())
      for (const viewport of [{ width: 360, height: 740 }, PHONE]) {
        await page.setViewportSize(viewport)
        await open(page, home)
        await expect(bell(page, lines, words)).toBeVisible()
        await take('home')
        await open(page, list)
        await isThere(page.getByRole('main'))
        await take('list')
        await open(page, account)
        await expect(page.getByRole('main').getByRole('button', { name: new RegExp(`^${shared.common.language}`) })).toBeVisible()
        await take('account')
      }
      await page.setViewportSize(LAPTOP)
      await open(page, home)
      await bell(page, lines, words).click()
      await isThere(panel(page, words))
      await take('panel')
      await open(page, list)
      await isThere(page.getByRole('main'))
      await take('list')
      await open(page, account)
      await expect(page.getByRole('main').getByRole('button', { name: new RegExp(`^${shared.common.language}`) })).toBeVisible()
      await take('account')
      expect(said, who).toEqual([])
      await page.context().close()
    }
    const visit = async (browser: Browser, who: string, phone: string, home: string, account: string, lines: number) =>
      shoot(who, await signInPartner(browser, phone), { home: `${PARTNERS}/${who}/${home}`, list: `${PARTNERS}/${who}/notifications`, account: `${PARTNERS}/${who}/${account}`, lines })
    await visit(browser, 'merchant', merchantPhone, 'orders', 'store/account', 2)
    await visit(browser, 'driver', driverPhone, 'orders', 'account', 1)
    await visit(browser, 'craftsman', craftsmanPhone, 'requests', 'account', 1)
    await shoot('customer', await customerAt(browser, call, customerPhone), { home: WEB, list: `${WEB}/notifications`, account: `${WEB}/account`, lines: 2 })
    const page = await signInPartner(browser, boss)
    await shoot('admin', page, { home: `${PARTNERS}/admin/more`, list: `${PARTNERS}/admin/notifications`, account: `${PARTNERS}/admin/settings`, lines: 0 })
  })
}
