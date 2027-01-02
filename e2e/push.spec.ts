import { fileURLToPath } from 'node:url'

import { type BrowserContext, expect, type Page, test } from '@playwright/test'

import { render } from '../supabase/functions/send-push/render.ts'
import { pathOf, tagOf } from '../supabase/functions/send-push/routes.ts'
import {
  ar, bell, type Call, changeAccount, createTestOrder, customerAt, deliverPush, en, fakePush, LAPTOP, layoutProblems, listen, lookAway, open, openStore, PARTNERS,
  PHONE, press, type PushRow, seedAdmin, seedApplicant, seedCustomer, seedDriver, signInPartner, takePushes, title, WEB,
} from './helpers'

// Notifications from the database to the screen of a browser. Only two parts are missing: the service of the browser
// (Google's, for Chrome), which no test may call, and the Edge Function, whose own tests cover the encryption.

// The whole browser, which the runner of CI has. The other tests run in a smaller shell of it.
test.use({ channel: 'chrome' })
// Each test empties the line of messages that they share.
test.describe.configure({ mode: 'default' })

const { driver, pending } = ar.partners
const { push, account } = ar.shared

const idOf = async (call: Call, number: number) => ((await call('GET', `orders?select=id&number=eq.${number}`)) as { id: string }[])[0]!.id
/** What the Edge Function would encrypt for this row. */
const payloadOf = (row: PushRow) => ({ ...render(row as Parameters<typeof render>[0], Date.now()), tag: tagOf(row), path: pathOf(row), lang: row.locale, dir: row.locale === 'ar' ? 'rtl' : 'ltr' })
/** What the device shows now, outside the page. */
const shown = (page: Page) => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title, body }) => ({ title, body })))

/** Somebody presses the notification. No tool can do it from outside, and a browser lets only a real press bring a tab to the front. */
async function pressNotification(context: BrowserContext) {
  await context.serviceWorkers()[0]!.evaluate(async () => {
    const scope = self as unknown as EventTarget & { registration: ServiceWorkerRegistration; NotificationEvent: new (type: string, init: object) => Event; WindowClient: { prototype: object } }
    Object.assign(scope.WindowClient.prototype, { focus: async () => {} })
    const [notification] = await scope.registration.getNotifications()
    scope.dispatchEvent(Object.assign(new scope.NotificationEvent('notificationclick', { notification }), { waitUntil: () => {} }))
  })
}

test('a driver hears of an order while looking elsewhere, and of nothing once signed out', async ({ browser }) => {
  test.slow()
  const [merchantPhone, customer, phone, boss] = ['+201100000500', '+201100000501', '+201100000502', '+201100000503']
  const name = 'مشويات الإشعارات'
  const { call } = await openStore(merchantPhone, name)
  await seedCustomer({ phone: customer, name: 'منى أحمد' })
  await seedDriver({ phone, name: 'محمود سيد', admin: await seedAdmin(boss) })
  const page = await signInPartner(browser, phone)
  const said = listen(page)
  const endpoint = await fakePush(page)
  await open(page, `${PARTNERS}/driver/orders`)
  await expect(page.getByText(ar.partners.push.ask.orders, { exact: true })).toHaveCount(0)
  await press(page, driver.shift.start)
  await press(page, push.on)
  await expect(page.getByText(push.isOn, { exact: true })).toBeVisible()
  await expect(page.getByText(driver.shift.onPush, { exact: true })).toBeVisible()

  const offer = async () => {
    const id = await idOf(call, await createTestOrder(merchantPhone, customer))
    await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
    return (await takePushes()).filter((row) => row.endpoint === endpoint && row.subject_id === id)
  }
  const rows = await offer()
  expect(rows).toMatchObject([{ kind: 'order_offer', role: 'driver', locale: 'ar' }])
  for (const secret of ['منى', customer.slice(3), 'شارع الجيش', 'صيدلية النور']) expect(JSON.stringify(rows), secret).not.toContain(secret)

  // Somebody who looks at Laffa hears the sound of the page, and that is enough.
  await page.bringToFront()
  await deliverPush(page, payloadOf(rows[0]!))
  // Longer than the worker waits for the answer of a page.
  await page.waitForTimeout(1000)
  expect(await shown(page)).toEqual([])
  // After a reload the browser wants a new press before it plays anything. Then the notification has to do.
  await open(page, `${PARTNERS}/driver/account`)
  await deliverPush(page, payloadOf(rows[0]!))
  await expect.poll(() => shown(page)).toEqual([{ title: 'أوردر متاح', body: expect.stringContaining(name) }])
  await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).forEach((one) => one.close()))
  await expect.poll(() => shown(page)).toEqual([])
  await lookAway(page)
  await deliverPush(page, payloadOf(rows[0]!))
  await expect.poll(() => shown(page)).toEqual([{ title: 'أوردر متاح', body: expect.stringContaining(name) }])
  await pressNotification(page.context())
  await expect(page).toHaveURL(/\/driver\/orders\?tab=offers$/)

  await open(page, `${PARTNERS}/driver/account`)
  await expect(page.getByRole('switch', { name: push.device, exact: true })).toBeChecked()
  // The circle around the person of this icon once covered the person.
  await expect(page.locator('nav a[aria-current=page] svg circle').last()).toHaveCSS('fill', 'none')
  await press(page, account.signOut)
  await expect(page).toHaveURL(/login/)
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).pushManager.getSubscription())).toBeNull()
  expect(await offer()).toEqual([])
  expect(said).toEqual([])
})

test('a customer hears of their order on every page but its own, which changes by itself', async ({ browser }) => {
  test.slow()
  const [merchantPhone, phone] = ['+201100000516', '+201100000517']
  const { call } = await openStore(merchantPhone, 'مشويات العميل')
  const mine = await seedCustomer({ phone, name: 'منى أحمد' })
  const id = await idOf(mine, await createTestOrder(merchantPhone, phone))
  const page = await customerAt(browser, call, phone)
  const said = listen(page)
  const endpoint = await fakePush(page)
  await open(page, `${WEB}/orders/${id}`)
  await press(page, push.on)
  await expect(page.getByText(push.isOn, { exact: true })).toBeVisible()
  await call('POST', 'rpc/accept_order', { p_order_id: id, p_prep_minutes: 20 })
  const rows = (await takePushes()).filter((row) => row.endpoint === endpoint)
  expect(rows).toMatchObject([{ kind: 'order_accepted', role: 'customer' }])

  await page.bringToFront()
  await deliverPush(page, payloadOf(rows[0]!))
  await page.waitForTimeout(1000)
  expect(await shown(page)).toEqual([])
  await open(page, WEB)
  await deliverPush(page, payloadOf(rows[0]!))
  await expect.poll(async () => (await shown(page)).map((one) => one.title)).toEqual([expect.stringContaining('المحل قبل طلبك')])
  await pressNotification(page.context())
  await expect(page).toHaveURL(new RegExp(`/orders/${id}$`))

  // They have seen that one. What comes to a page that stays open is counted under the bell as soon as the device is told.
  await open(page, WEB)
  await expect(bell(page)).toBeVisible()
  const next = await idOf(mine, await createTestOrder(merchantPhone, phone))
  await call('POST', 'rpc/accept_order', { p_order_id: next, p_prep_minutes: 20 })
  await deliverPush(page, payloadOf((await takePushes()).find((row) => row.endpoint === endpoint)!))
  await expect(bell(page, 1)).toBeVisible()
  expect(said).toEqual([])
})

test('somebody who waits is told that they are approved', async ({ browser }) => {
  test.slow()
  const [phone, boss] = ['+201100000504', '+201100000505']
  await seedApplicant({ phone, name: 'حلويات الانتظار' })
  const admin = await seedAdmin(boss)
  const page = await signInPartner(browser, phone)
  const endpoint = await fakePush(page, { device: 'android' })
  await open(page, `${PARTNERS}/pending`)
  await press(page, pending.notify)
  await expect(page.getByText(pending.willNotify, { exact: true })).toBeVisible()

  const [sent] = (await admin('GET', `partner_applications?select=profile_id,submitted_at,profile:profiles!partner_applications_profile_id_fkey!inner(phone)&profile.phone=eq.${encodeURIComponent(phone)}`)) as { profile_id: string; submitted_at: string }[]
  await admin('POST', 'rpc/review_partner', { p_profile_id: sent!.profile_id, p_submitted_at: sent!.submitted_at, p_approve: true })
  const rows = (await takePushes()).filter((row) => row.endpoint === endpoint)
  expect(rows).toMatchObject([{ kind: 'account_approved', role: 'merchant' }])
  await lookAway(page)
  await deliverPush(page, payloadOf(rows[0]!))
  await expect.poll(async () => (await shown(page)).map((one) => one.title)).toEqual(['حسابك اتوافق عليه'])
})

const SIZES = [{ width: 360, height: 740 }, PHONE, LAPTOP]
type Screen = { name: string; path: string; device?: 'iphone'; isBlocked?: boolean; /** On since an earlier visit. */ isOn?: boolean; prepare?: (page: Page) => Promise<void> }

/** Every screen at every size, on a phone with Android and at a computer. */
async function shoot(page: Page, site: string, phone: string, locale: 'ar' | 'en', screens: Screen[]) {
  const said = listen(page)
  // A switch that is on its way looks like one that is off.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport)
    for (const { name, path, device = viewport === LAPTOP ? 'computer' : 'android', isBlocked, isOn, prepare } of screens) {
      if (device === 'iphone' && viewport === LAPTOP) continue
      await fakePush(page, { device, isBlocked, isOnFor: isOn ? phone : undefined })
      await open(page, `${site}/${path}`)
      await expect(page.locator('html')).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      await prepare?.(page)
      await page.evaluate(() => document.fonts.ready)
      // A page for customers may be longer than a laptop.
      const problems = (await layoutProblems(page)).filter((text) => site === PARTNERS || !text.startsWith('the whole page'))
      expect.soft(problems, `${name} at ${viewport.width}`).toEqual([])
      await page.screenshot({ path: fileURLToPath(new URL(`./screens/push-${locale}-${viewport.width}-${name}.png`, import.meta.url)), fullPage: viewport !== LAPTOP })
    }
  }
  expect(said).toEqual([])
}

for (const [locale, merchantPhone, customer, phone, boss, waiting] of [
  ['ar', '+201100000506', '+201100000507', '+201100000508', '+201100000509', '+201100000510'],
  ['en', '+201100000511', '+201100000512', '+201100000513', '+201100000514', '+201100000515'],
] as const) {
  test(`everything about notifications fits every screen (${locale})`, async ({ browser }) => {
    test.setTimeout(240_000)
    const words = locale === 'ar' ? ar : en
    const see = (text: string) => async (page: Page) => void (await expect(page.getByText(text, { exact: true }).first()).toBeVisible())
    const pressAndSee = (button: string, name: string) => async (page: Page) => {
      await press(page, button)
      await expect(page.getByRole('dialog', { name, exact: true })).toBeVisible()
    }
    const { push: texts } = words.shared
    const { call } = await openStore(merchantPhone, `مشويات ومأكولات الحاج عبد العزيز ${locale}`)
    const mine = await seedCustomer({ phone: customer, name: 'عبد الرحمن محمد عبد العزيز' })
    const asDriver = await seedDriver({ phone, name: 'محمود سيد عبد الحميد', admin: await seedAdmin(boss) })
    await asDriver('PATCH', 'drivers?is_available=eq.false', { is_available: true })
    await seedApplicant({ phone: waiting, name: `حلويات ${locale}` })
    const number = await createTestOrder(merchantPhone, customer)
    const order = `orders/${await idOf(mine, number)}`
    for (const one of [merchantPhone, customer, phone, boss, waiting]) await changeAccount(one, { locale })

    const visit = async (who: string, screens: Screen[]) => {
      const page = await signInPartner(browser, who, LAPTOP)
      await shoot(page, PARTNERS, who, locale, screens)
      await page.context().close()
    }
    await visit(merchantPhone, [
      { name: 'merchant-ask', path: 'merchant/orders', prepare: async (page) => { await press(page, words.partners.merchant.reception.start); await see(words.partners.push.ask.orders)(page) } },
      { name: 'merchant-account', path: 'merchant/store/account', isOn: true, prepare: see(texts.youGet) },
    ])
    await visit(phone, [
      { name: 'driver-ask', path: 'driver/orders', prepare: see(words.partners.push.ask.orders) }, { name: 'driver-silent', path: 'driver/orders', isOn: true, prepare: see(words.partners.driver.shift.silentPush) },
      { name: 'driver-account', path: 'driver/account', isOn: true, prepare: see(texts.youGet) },
      { name: 'help', path: 'driver/account', isBlocked: true, prepare: pressAndSee(texts.unblock, texts.help.title) },
      { name: 'help-iphone', path: 'driver/account', device: 'iphone', prepare: pressAndSee(texts.how, texts.home.title) },
    ])
    await visit(boss, [{ name: 'admin-settings', path: 'admin/settings', isOn: true, prepare: see(texts.youGet) }])
    await visit(waiting, [
      { name: 'pending', path: 'pending', prepare: see(words.partners.pending.notify) }, { name: 'pending-blocked', path: 'pending', isBlocked: true, prepare: see(texts.state.blocked) },
      {
        name: 'pending-on', path: 'pending', isOn: true,
        prepare: async (page) => void (await expect(page.getByText(words.partners.pending.willNotify, { exact: true }).or(page.getByText(words.partners.pending.willNotifyWide, { exact: true }))).toBeVisible()),
      },
    ])
    const page = await customerAt(browser, call, customer)
    await shoot(page, WEB, customer, locale, [
      { name: 'order', path: order, prepare: see(words.web.push.ask.order) }, { name: 'order-iphone', path: order, device: 'iphone', prepare: see(texts.state.homeScreen) },
      { name: 'account', path: 'account', isOn: true, prepare: async (one) => void (await expect(one.getByRole('switch', { name: texts.device, exact: true })).toBeChecked()) },
      { name: 'account-blocked', path: 'account', isBlocked: true, prepare: see(words.web.push.row.blocked) },
    ])
    await expect(title(page, words.shared.account.title)).toBeVisible()
  })
}
