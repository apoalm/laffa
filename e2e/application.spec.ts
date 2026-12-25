import { expect, test } from '@playwright/test'

import {
  applyAsDriver,
  applyAsMerchant,
  ar,
  enterCode,
  enterPassword,
  enterPhone,
  enterProfile,
  fakeUploads,
  freePhone,
  open,
  PARTNERS,
  press,
  seedAccount,
  title,
} from './helpers'

const { auth } = ar.shared
const { application, pending } = ar.partners

test('a new merchant sends the store, and waits', async ({ page }) => {
  const phone = '+201000000007'
  await freePhone(phone)
  await open(page, `${PARTNERS}/`)
  await enterPhone(page, phone)
  await enterCode(page)
  await page.getByRole('radio', { name: auth.profile.role.merchant, exact: true }).click()
  await enterProfile(page, 'محل التجربة')
  await applyAsMerchant(page, 'مشويات التجربة')

  await open(page, `${PARTNERS}/merchant`)
  await expect(title(page, pending.title)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/pending`)
})

test('the photos of a driver leave the phone small, and as WebP', async ({ page }) => {
  const phone = '+201100000011'
  await seedAccount({ phone, name: 'مندوب تجربة', role: 'driver', status: 'pending' })
  const uploads = await fakeUploads(page)
  await open(page, `${PARTNERS}/`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await applyAsDriver(page)

  expect(uploads.map(({ kind, type }) => [kind, type])).toEqual([
    ['id_card', 'image/webp'],
    ['id_card', 'image/webp'],
    ['selfie', 'image/webp'],
  ])
  const size = await page.evaluate(async (data) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob())
    return [picture.width, picture.height]
  }, uploads[0]!.bytes.toString('base64'))
  expect(size).toEqual([1600, 1067])
})

test('somebody who chose the wrong work changes it, and what was typed for it is gone', async ({ page }) => {
  const phone = '+201100000012'
  await seedAccount({ phone, name: 'أحمد سمير', role: 'merchant', status: 'pending' })
  await open(page, `${PARTNERS}/`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, application.titleStore)).toBeVisible()
  await page.getByLabel(application.store.name, { exact: true }).fill('محل')

  await press(page, application.wrongRole.link)
  await page.getByRole('radio', { name: auth.profile.role.driver, exact: true }).click()
  await press(page, application.wrongRole.submit)
  await expect(title(page, application.title)).toBeVisible()

  await page.reload()
  await expect(title(page, application.title)).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain('محل')
})
