import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  applyAsDriver,
  ar,
  enterPassword,
  enterPhone,
  fakeUploads,
  field,
  makePhoto,
  open,
  PARTNERS,
  press,
  seedAccount,
  title,
} from './helpers'

const { admin, application, areas, pending, review } = ar.partners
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
  await expect(title(driver, areas.driver)).toBeVisible()
  await expect(driver).toHaveURL(`${PARTNERS}/driver`)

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
  await expect(title(driver, areas.driver)).toBeVisible()
})

test('the bar at the bottom of a phone is a column on a wide screen, in both directions', async ({ browser }) => {
  const page = await signIn(browser, { phone: '+201100000015', name: 'أدمن الشاشات', role: 'admin' })
  await expect(title(page, admin.nav.partners)).toBeVisible()
  const nav = page.getByRole('navigation')
  const link = (name: string) => nav.getByRole('link', { name, exact: true })
  const boxOf = async () => (await nav.boundingBox())!

  expect((await boxOf()).y).toBeGreaterThan(700)
  await expect(link(admin.nav.more)).toBeVisible()
  await expect(link(admin.nav.settings)).toBeHidden()

  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(link(admin.nav.settings)).toBeVisible()
  await expect(link(admin.nav.more)).toBeHidden()
  // At the start of the line, which is the right in Arabic.
  expect((await boxOf()).x).toBeGreaterThan(1000)
  await press(page, 'English')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  expect((await boxOf()).x).toBeLessThan(100)
})
