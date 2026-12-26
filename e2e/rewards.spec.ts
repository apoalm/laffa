import { fileURLToPath } from 'node:url'

import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  ar, type Call, callAs, changeAccount, en, enterCode, enterPassword, enterPhone, field, freePhone, LAPTOP, layoutProblems, listen, open, openStore, PARTNERS,
  PASSWORD, PHONE, placeOf, press, seedAdmin, seedCustomer, seedDriver, signInPartner, title, WEB,
} from './helpers'

// What Laffa gives for orders that arrived, and for the friends of a customer. pgTAP has the rules: here is what people see.

const pounds = (amount: string) => new RegExp(`(^|\\D)${amount}\\sج\\.م`)

async function deviceOf(browser: Browser, call: Call, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  return { page, said: listen(page) }
}
async function signIn(page: Page, phone: string) {
  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
}

/** A store and a driver, and how an order gets from the one to the other. */
async function openTown(phones: { merchant: string; driver: string; admin: string }, store: string) {
  const { call, storeId, kofta } = await openStore(phones.merchant, store)
  const asAdmin = await seedAdmin(phones.admin)
  const asDriver = await seedDriver({ phone: phones.driver, name: 'محمود سيد', admin: asAdmin })
  await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
  const [small] = (await call('GET', `product_options?select=id&store_id=eq.${storeId}&name=eq.${encodeURIComponent('صغير')}`)) as { id: string }[]
  const items = [{ product_id: kofta, option_ids: [small!.id], pieces: 1 }]
  /** An order of 120 pounds that arrives. */
  async function deliver(mine: Call) {
    const [address] = (await mine('GET', 'customer_addresses?select=id')) as { id: string }[]
    const id = (await mine('POST', 'rpc/place_order', {
      p_request_id: crypto.randomUUID(), p_store_id: storeId, p_items: items, p_address_id: address!.id, p_note: null, p_total_cents: 13_500,
    })) as string
    await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
    for (const step of ['claim_order', 'mark_picked_up', 'mark_delivered']) await asDriver('POST', `rpc/${step}`, { p_order_id: id })
  }
  return { call, asAdmin, deliver }
}

test('a friend signs up with a code, and their first order pays the one who sent it', async ({ browser }) => {
  test.slow()
  const [friendPhone, inviter] = ['+201000000010', '+201100000351']
  await freePhone(friendPhone)
  const { call, deliver } = await openTown({ merchant: '+201100000350', driver: '+201100000352', admin: '+201100000353' }, 'مشويات الدعوة')
  const mine = await seedCustomer({ phone: inviter, name: 'منى أحمد' })
  const [me] = (await mine('GET', 'profiles?select=invite_code')) as { invite_code: string }[]

  const friend = await deviceOf(browser, call)
  await open(friend.page, `${WEB}/login`)
  await enterPhone(friend.page, friendPhone)
  await enterCode(friend.page)
  const { profile } = ar.shared.auth
  await expect(title(friend.page, profile.title)).toBeVisible()
  await field(friend.page, profile.name).fill('سارة محمود')
  // Without its optional mark.
  await friend.page.getByLabel(profile.invite).fill(me!.invite_code.toLowerCase())
  await field(friend.page, ar.shared.auth.password.label).fill(PASSWORD)
  await press(friend.page, profile.submit)
  await expect(friend.page).not.toHaveURL(/login/)

  // An account alone brings nothing.
  const { page, said } = await deviceOf(browser, call)
  await signIn(page, inviter)
  await open(page, `${WEB}/account/wallet`)
  await expect(page.locator('[data-balance]')).toContainText(pounds('0'))
  await expect(page.getByRole('button', { name: ar.web.profile.share, exact: true })).toBeVisible()

  const theirs = await callAs(friendPhone)
  const [zone] = (await theirs('GET', 'zones?select=id&name_en=eq.El%20Hamra&limit=1')) as { id: number }[]
  await theirs('POST', 'customer_addresses', { label: 'البيت', zone_id: zone!.id, street: 'شارع الجيش بيت 3', phone: friendPhone })
  await deliver(theirs)

  await page.reload()
  await expect(page.locator('[data-balance]')).toContainText(pounds('10'))
  await expect(page.locator('[data-entry]')).toHaveCount(1)
  await expect(page.locator('[data-entry]')).toContainText(ar.shared.wallet.type.referral_reward)
  // The friend got nothing but a step on the way to a reward of their own.
  await open(friend.page, `${WEB}/account/wallet`)
  await expect(friend.page.locator('[data-balance]')).toContainText(pounds('0'))
  await expect(friend.page.getByRole('progressbar').first()).toHaveAttribute('aria-valuenow', '1')
  expect([...said, ...friend.said]).toEqual([])
})

for (const [locale, merchant, customer, driver, admin] of [
  ['ar', '+201100000354', '+201100000355', '+201100000356', '+201100000357'],
  ['en', '+201100000358', '+201100000359', '+201100000360', '+201100000361'],
] as const) {
  test(`the rewards fit every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const words = locale === 'ar' ? ar : en
    const { call, deliver } = await openTown({ merchant, driver, admin }, `مشويات المكافآت ${locale}`)
    const mine = await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز إبراهيم' })
    // The tenth one brings the reward of the month, so the report has a line.
    for (let i = 0; i < 10; i++) await deliver(mine)

    async function shoot(page: Page, name: string, url: string, ready: () => Promise<unknown>) {
      const isShop = url.startsWith(WEB)
      for (const viewport of [{ width: 360, height: 740 }, PHONE, LAPTOP]) {
        await page.setViewportSize(viewport)
        await open(page, url)
        await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
        await expect(page.getByRole('status', { name: words.shared.common.loading })).toHaveCount(0)
        await ready()
        await page.evaluate(() => document.fonts.ready)
        // Only a dashboard keeps its page still and scrolls inside.
        const problems = (await layoutProblems(page)).filter((one) => !isShop || !one.startsWith('the whole page scrolls'))
        expect.soft(problems, `${name} at ${viewport.width}`).toEqual([])
        const path = fileURLToPath(new URL(`./screens/rewards-${locale}-${viewport.width}-${name}.png`, import.meta.url))
        await page.screenshot({ path, fullPage: isShop || viewport !== LAPTOP })
      }
    }

    await changeAccount(customer, { locale })
    const { page, said } = await deviceOf(browser, call, LAPTOP)
    await signIn(page, customer)
    await shoot(page, 'wallet', `${WEB}/account/wallet`, async () => {
      await expect(page.getByText(words.web.rewards.reached, { exact: true })).toBeVisible()
      await expect(page.locator('[data-entry]')).toHaveCount(1)
    })
    expect(said).toEqual([])

    await changeAccount(admin, { locale })
    const adminPage = await signInPartner(browser, admin, LAPTOP)
    const { rewards, nav } = words.partners.admin
    const isLoaded = async () => {
      await expect(title(adminPage, nav.rewards)).toBeVisible()
      await expect(adminPage.getByRole('form', { name: rewards.referral.title, exact: true })).toBeVisible()
      await expect(adminPage.locator('[data-line]').first()).toBeVisible()
    }
    await shoot(adminPage, 'admin', `${PARTNERS}/admin/rewards`, isLoaded)
    await shoot(adminPage, 'admin-new', `${PARTNERS}/admin/rewards`, async () => {
      await isLoaded()
      await press(adminPage, rewards.new)
      await expect(adminPage.getByRole('dialog')).toBeVisible()
    })
    await shoot(adminPage, 'admin-more', `${PARTNERS}/admin/more`, () => expect(title(adminPage, nav.more)).toBeVisible())
  })
}
