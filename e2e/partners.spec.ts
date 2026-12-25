import { expect, type Page, test } from '@playwright/test'

import {
  applyAsDriver,
  applyAsMerchant,
  ar,
  changeAccount,
  enterCode,
  enterPassword,
  enterPhone,
  enterProfile,
  fakeUploads,
  follow,
  freePhone,
  grantAdmin,
  open,
  PARTNERS,
  press,
  seedAccount,
  seedMerchant,
  stack,
  title,
  WEB,
} from './helpers'

const { auth } = ar.shared
const { admin, application, areas, merchant, pending, review, wrongApp } = ar.partners

test('a new driver applies and waits for approval, then reaches the driver area and no other', async ({ context, page }) => {
  const phone = '+201000000005'
  const name = 'أحمد فتحي'
  await freePhone(phone)

  await open(page, `${PARTNERS}/`)
  await enterPhone(page, phone)
  await enterCode(page)
  await expect(title(page, auth.profile.title)).toBeVisible()
  await page.close()

  // Coming back goes on from the name.
  const later = await context.newPage()
  await fakeUploads(later)
  await open(later, `${PARTNERS}/`)
  await expect(title(later, auth.profile.title)).toBeVisible()
  await later.getByRole('radio', { name: auth.profile.role.driver, exact: true }).click()
  await enterProfile(later, name)
  await expect(title(later, application.title)).toBeVisible()
  await applyAsDriver(later)
  await expect(later).toHaveURL(`${PARTNERS}/pending`)

  await open(later, `${PARTNERS}/driver`)
  await expect(later).toHaveURL(`${PARTNERS}/pending`)
  await press(later, review.checkAgain)
  await expect(later.getByText(pending.unchanged, { exact: true })).toBeVisible()

  await changeAccount(phone, { status: 'active' })
  await press(later, review.checkAgain)
  await expect(title(later, areas.driver)).toBeVisible()
  await expect(later.getByRole('heading', { name, exact: true })).toBeVisible()
  await expect(later).toHaveURL(`${PARTNERS}/driver`)

  await open(later, `${PARTNERS}/admin`)
  await expect(title(later, areas.driver)).toBeVisible()
  await expect(later).toHaveURL(`${PARTNERS}/driver`)
})

/** Headless Chromium shows every tab at once, so the page is told that it was hidden and shown again. */
const returnToTab = (page: Page) =>
  page.evaluate(() => {
    for (const state of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
    }
  })

test('a merchant who comes back to the tab after the approval sees the merchant area', async ({ page }) => {
  const phone = '+201100000003'
  await seedAccount({ phone, name: 'Mina Adel', role: 'merchant', status: 'pending' })

  await page.clock.install()
  await open(page, `${PARTNERS}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await applyAsMerchant(page, 'محل مينا')

  await changeAccount(phone, { status: 'active' })
  // A tab asks at most once a minute.
  await page.clock.fastForward('01:01')
  await returnToTab(page)
  await expect(title(page, merchant.nav.orders)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/merchant/orders?tab=new`)
})

test('an account that grant-admin.mjs made an admin reaches the admin area', async ({ page }) => {
  const phone = '+201100000004'
  const name = 'هدى إبراهيم'
  await seedAccount({ phone, name })
  const { stdout, stderr } = await grantAdmin(phone)
  expect(stdout).toContain(`${phone} is now an active admin.`)
  expect((stdout + stderr).includes(stack.secretKey), 'the script prints the secret key').toBe(false)

  await open(page, `${PARTNERS}/admin`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, admin.nav.partners)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/admin/partners?tab=waiting`)
  await follow(page, admin.nav.more)
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
})

test('a merchant cannot open the admin area', async ({ page }) => {
  const phone = '+201100000005'
  await seedMerchant({ phone, name: 'محل السلام' })

  // Neither by asking for it before the sign-in, nor after it.
  await open(page, `${PARTNERS}/admin`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, merchant.nav.orders)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/merchant/orders?tab=new`)

  await open(page, `${PARTNERS}/admin`)
  await expect(title(page, merchant.nav.orders)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/merchant/orders?tab=new`)
})

test('a customer is sent to the customer site and signed out', async ({ page }) => {
  const phone = '+201100000006'
  await seedAccount({ phone, name: 'ليلى عمر' })

  await open(page, `${PARTNERS}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, wrongApp.title)).toBeVisible()
  await expect(page).toHaveURL(`${PARTNERS}/wrong-app`)
  await expect(page.getByRole('link', { name: wrongApp.openWeb, exact: true })).toHaveAttribute('href', WEB)

  await open(page, `${PARTNERS}/`)
  await expect(title(page, auth.welcome.title)).toBeVisible()
})

// Ports of localhost share their cookies.
test('each site has its own session', async ({ page }) => {
  const customer = { phone: '+201100000007', name: 'نور خالد' }
  const owner = { phone: '+201100000008', name: 'محل الأمل' }
  await seedAccount(customer)
  await seedMerchant(owner)

  await open(page, `${WEB}/login?redirect=/account`)
  await enterPhone(page, customer.phone)
  await enterPassword(page)
  await expect(page.getByRole('heading', { name: customer.name, exact: true })).toBeVisible()

  await open(page, `${PARTNERS}/`)
  await expect(title(page, auth.welcome.title)).toBeVisible()
  await enterPhone(page, owner.phone)
  await enterPassword(page)
  await expect(title(page, merchant.nav.orders)).toBeVisible()

  await open(page, `${WEB}/account`)
  await expect(page.getByRole('heading', { name: customer.name, exact: true })).toBeVisible()
})
