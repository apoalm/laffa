import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  applyAsDriver,
  ar,
  chooseFrom,
  en,
  enterPassword,
  enterPhone,
  fakeUploads,
  field,
  makePhoto,
  navLink,
  open,
  PARTNERS,
  press,
  seedAccount,
  title,
} from './helpers'

const { admin, application, pending, review } = ar.partners
const texts = admin.partners

/** Somebody at their own device. */
async function signIn(browser: Browser, account: Parameters<typeof seedAccount>[0]) {
  await seedAccount(account)
  const context = await browser.newContext()
  const page = await context.newPage()
  await fakeUploads(page)
  await open(page, `${PARTNERS}/`)
  await enterPhone(page, account.phone)
  await enterPassword(page)
  return page
}

const row = (page: Page, name: string) => page.getByRole('main').getByRole('link').filter({ hasText: name })
const saysTo = (text: string, name: string) => text.replace('{{name}}', name)

test('a driver is rejected, sends a better photo, is approved, and is suspended for a while', async ({ browser }) => {
  test.slow()
  const name = 'مندوب الرحلة'
  const driver = await signIn(browser, { phone: '+201100000013', name, role: 'driver', status: 'pending' })
  await applyAsDriver(driver)

  // On a phone.
  const boss = await signIn(browser, { phone: '+201100000014', name: 'أدمن الرحلة', role: 'admin' })
  await expect(title(boss, admin.nav.orders)).toBeVisible()
  // Its name has the number of those who wait.
  await boss.getByRole('navigation').getByRole('link', { name: admin.nav.partners }).click()
  await expect(title(boss, admin.nav.partners)).toBeVisible()
  await row(boss, name).click()
  await expect(title(boss, name)).toBeVisible()
  await expect(boss.getByRole('button', { name: ar.shared.upload.open.replace('{{name}}', texts.photoFront) })).toBeVisible()
  await press(boss, texts.reject)
  await press(boss, texts.rejectConfirm)
  await expect(boss.getByText(ar.shared.errors.reason_invalid, { exact: true })).toBeVisible()
  await boss.getByRole('radio', { name: texts.reasons.idUnclear.split('.')[0], exact: true }).click()
  await press(boss, texts.rejectConfirm)
  await expect(boss.getByText(saysTo(texts.rejected, name), { exact: true })).toBeVisible()
  await expect(title(boss, admin.nav.partners)).toBeVisible()
  await expect(row(boss, name)).toHaveCount(0)

  await press(driver, review.checkAgain)
  await expect(title(driver, application.title)).toBeVisible()
  await expect(driver.getByText(texts.reasons.idUnclear, { exact: true })).toBeVisible()
  await press(driver, ar.shared.upload.remove.replace('{{name}}', application.photos.front))
  await driver.getByLabel(new RegExp(`^${application.photos.front}`)).setInputFiles(await makePhoto(driver))
  await expect(driver.getByText(ar.shared.upload.done, { exact: true })).toHaveCount(3)
  await press(driver, application.submitAgain)
  await expect(title(driver, pending.title)).toBeVisible()

  await boss.reload()
  await row(boss, name).click()
  await expect(title(boss, name)).toBeVisible()
  await press(boss, texts.approve)
  await expect(boss.getByText(saysTo(texts.approved, name), { exact: true })).toBeVisible()
  await boss.getByRole('radio', { name: texts.tabs.active, exact: true }).click()
  await expect(row(boss, name)).toBeVisible()

  await press(driver, review.checkAgain)
  await expect(title(driver, ar.partners.driver.nav.orders)).toBeVisible()
  await expect(driver).toHaveURL(`${PARTNERS}/driver/orders`)

  await row(boss, name).click()
  const freeUntil = field(boss, texts.terms.freeUntil)
  // The approval gave the free months.
  await expect(freeUntil).not.toHaveValue('')
  await freeUntil.fill('2030-03-15')
  await press(boss, ar.shared.common.save)
  await expect(boss.getByText(ar.shared.common.saved, { exact: true })).toBeVisible()
  await boss.reload()
  await expect(freeUntil).toHaveValue('2030-03-15')

  await press(boss, texts.suspend)
  await boss.getByRole('dialog').getByRole('button', { name: texts.suspend, exact: true }).click()
  await expect(boss.getByRole('button', { name: texts.restore, exact: true })).toBeVisible()
  await driver.reload()
  await expect(title(driver, ar.shared.account.suspended.title)).toBeVisible()

  await press(boss, texts.restore)
  await expect(boss.getByRole('button', { name: texts.suspend, exact: true })).toBeVisible()
  await driver.reload()
  await expect(title(driver, ar.partners.driver.nav.orders)).toBeVisible()
})

test('an admin opens a new center from nothing, and a new merchant finds it', async ({ browser }) => {
  test.slow()
  const { places } = admin
  // Places are never deleted, so a second try needs names of its own.
  const id = Date.now().toString(36)
  const [governorate, center, zone] = [`محافظة ${id}`, `مركز ${id}`, `منطقة ${id}`]
  const boss = await signIn(browser, { phone: '+201100000016', name: 'أدمن المكان', role: 'admin' })
  await expect(title(boss, admin.nav.orders)).toBeVisible()
  await navLink(boss, admin.nav.more).click()
  await boss.getByRole('main').getByRole('link', { name: admin.nav.places, exact: true }).click()

  const sheet = boss.getByRole('dialog')
  const fill = (label: string, value: string) => sheet.getByLabel(label, { exact: true }).fill(value)
  const send = async (label: string) => {
    await sheet.getByRole('button', { name: label, exact: true }).click()
    await expect(sheet).toHaveCount(0)
  }
  await press(boss, places.addGovernorate)
  await fill(places.nameAr, governorate)
  await fill(places.nameEn, `Governorate ${id}`)
  await send(places.addGovernorate)
  await press(boss, saysTo(places.addCenterIn, governorate))
  await fill(places.nameAr, center)
  await fill(places.nameEn, `Center ${id}`)
  await send(places.addCenter)
  await expect(title(boss, center)).toBeVisible()

  // Without an area it does not open.
  const status = (name: string) => boss.getByRole('radio', { name, exact: true })
  await status(places.status.active).click()
  await press(boss, places.openConfirm)
  await expect(sheet.getByText(ar.shared.errors.center_needs_zone, { exact: true })).toBeVisible()
  await send(ar.shared.common.back)
  await expect(status(places.status.hidden)).toBeChecked()

  await press(boss, places.addZone)
  await fill(places.nameAr, zone)
  await fill(places.nameEn, `Area ${id}`)
  await fill(places.fee, '٢٠')
  await fill(places.minutes, '10')
  await send(places.addZone)
  await expect(boss.getByText(zone, { exact: true })).toBeVisible()
  await boss.getByRole('tab', { name: places.sections, exact: true }).click()
  const restaurants = boss.getByRole('switch', { name: saysTo(places.sectionOpen, 'مطاعم'), exact: true })
  await restaurants.click()
  await expect(restaurants).toBeChecked()
  await status(places.status.active).click()
  await send(places.openConfirm)
  await boss.reload()
  await expect(status(places.status.active)).toBeChecked()
  await expect(restaurants).toBeChecked()

  const merchant = await signIn(browser, { phone: '+201100000017', name: 'تاجر المكان', role: 'merchant', status: 'pending' })
  await expect(title(merchant, application.titleStore)).toBeVisible()
  await chooseFrom(merchant, application.center.label, `${center}، ${governorate}`)
  await chooseFrom(merchant, application.store.section, 'مطاعم')
  await chooseFrom(merchant, application.place.zone, zone)
})

test('an admin adds a trade, and moves it up', async ({ browser }) => {
  const { sections } = admin
  // Trades are never deleted, so a second try needs a name of its own.
  const name = `صنعة ${Date.now().toString(36)}`
  const boss = await signIn(browser, { phone: '+201100000018', name: 'أدمن الصنايع', role: 'admin' })
  await expect(title(boss, admin.nav.orders)).toBeVisible()
  await navLink(boss, admin.nav.more).click()
  await boss.getByRole('main').getByRole('link', { name: admin.nav.sections, exact: true }).click()
  await boss.getByRole('radio', { name: sections.trades, exact: true }).click()
  await press(boss, sections.addTrade)
  await expect(title(boss, sections.newTrade)).toBeVisible()
  await field(boss, admin.places.nameAr).fill(name)
  await field(boss, admin.places.nameEn).fill('A new trade')
  await boss.getByRole('radio', { name: 'hammer', exact: true }).click()
  // Nobody else has to see it.
  await boss.getByRole('switch', { name: sections.tradeVisible, exact: true }).click()
  await press(boss, ar.shared.common.save)

  const trades = boss.getByRole('main').getByRole('listitem')
  await expect(trades.last()).toContainText(name)
  await expect(trades.last()).toContainText(sections.hidden)
  const up = boss.getByRole('button', { name: saysTo(ar.shared.common.moveUp, name), exact: true })
  const saved = boss.waitForResponse((response) => response.url().endsWith('/rpc/reorder'))
  await up.click()
  await expect(trades.last()).not.toContainText(name)
  await expect(up).toBeFocused()
  expect((await saved).status()).toBe(204)
  await boss.reload()
  await expect(trades.nth(-2)).toContainText(name)
})

test('an admin adds a banner with a photo, and deletes it', async ({ browser }) => {
  const { banners, sections } = admin
  const name = `بانر ${Date.now().toString(36)}`
  const boss = await signIn(browser, { phone: '+201100000019', name: 'أدمن البانرات', role: 'admin' })
  await expect(title(boss, admin.nav.orders)).toBeVisible()
  await navLink(boss, admin.nav.more).click()
  await boss.getByRole('main').getByRole('link', { name: admin.nav.banners, exact: true }).click()
  await expect(title(boss, admin.nav.banners)).toBeVisible()
  await press(boss, banners.add)
  await expect(title(boss, banners.new)).toBeVisible()

  await field(boss, banners.titleField).fill(name)
  await boss.getByRole('radio', { name: sections.colors.navy, exact: true }).click()
  await boss.getByRole('radio', { name: banners.insideImage, exact: true }).click()
  await boss.getByLabel(new RegExp(`^${banners.image}`)).setInputFiles(await makePhoto(boss))
  await expect(boss.getByText(ar.shared.upload.done, { exact: true })).toBeVisible()
  await boss.getByRole('radio', { name: banners.opensSection, exact: true }).click()
  await chooseFrom(boss, banners.section, 'صيدليات')
  await press(boss, ar.shared.common.save)
  // The English title is missing, so its tab opens.
  await expect(boss.getByRole('tab', { name: banners.english, exact: true })).toHaveAttribute('aria-selected', 'true')
  await field(boss, banners.titleField).fill('A new banner')
  await press(boss, ar.shared.common.save)
  await expect(title(boss, admin.nav.banners)).toBeVisible()
  await expect(row(boss, name)).toContainText(banners.state.running)
  await expect(row(boss, name)).toContainText(banners.everywhere)

  await row(boss, name).click()
  await press(boss, banners.delete)
  await boss.getByRole('dialog').getByRole('button', { name: banners.delete, exact: true }).click()
  await expect(boss.getByText(banners.deleted, { exact: true })).toBeVisible()
  await expect(row(boss, name)).toHaveCount(0)
})

test('an admin changes a setting, and it stays', async ({ browser }) => {
  const { settings } = admin
  const boss = await signIn(browser, { phone: '+201100000020', name: 'أدمن الإعدادات', role: 'admin' })
  await expect(title(boss, admin.nav.orders)).toBeVisible()
  await open(boss, `${PARTNERS}/admin/settings`)
  // The settings are the same for every test, and no other test looks at this one.
  const card = boss.getByRole('form', { name: settings.after.title, exact: true })
  const days = card.getByLabel(settings.after.review, { exact: true })
  const next = (await days.inputValue()) === '9' ? '8' : '9'
  await days.fill(next)
  await card.getByRole('button', { name: ar.shared.common.save, exact: true }).click()
  await expect(boss.getByText(ar.shared.common.saved, { exact: true })).toBeVisible()
  await boss.reload()
  await expect(days).toHaveValue(next)
})

test('the bar at the bottom of a phone is a column on a wide screen, in both directions', async ({ browser }) => {
  const page = await signIn(browser, { phone: '+201100000015', name: 'أدمن الشاشات', role: 'admin' })
  await expect(title(page, admin.nav.orders)).toBeVisible()
  const nav = page.getByRole('navigation')
  const link = (name: string) => nav.getByRole('link', { name, exact: true })
  const boxOf = async () => (await nav.boundingBox())!

  expect((await boxOf()).y).toBeGreaterThan(700)
  await expect(navLink(page, admin.nav.more)).toBeVisible()
  await expect(link(admin.nav.settings)).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(link(admin.nav.settings)).toBeVisible()
  await expect(navLink(page, admin.nav.more)).toBeHidden()
  // At the start of the line, which is the right in Arabic.
  expect((await boxOf()).x).toBeGreaterThan(1000)
  // The style changes at once, and the header of the phone leaves a moment later, with its language button.
  await expect(page.getByRole('main').getByRole('button', { name: 'English', exact: true })).toHaveCount(0)
  await press(page, 'English')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  expect((await boxOf()).x).toBeLessThan(100)

  // Only the parts scroll, and never the whole page, also with the longest form.
  await open(page, `${PARTNERS}/admin/banners/new`)
  await expect(page.getByRole('button', { name: en.shared.common.save, exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0)
})
