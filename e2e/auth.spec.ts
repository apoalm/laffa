import { expect, test } from '@playwright/test'

import {
  ar,
  enterCode,
  enterPassword,
  enterPhone,
  enterProfile,
  field,
  follow,
  freePhone,
  open,
  PARTNERS,
  press,
  seedAccount,
  seedUnfinishedAccount,
  title,
  WEB,
} from './helpers'

// The customer site. Numbers that get a code are test numbers of supabase/config.jsonc, one for each test,
// because a second code to a number is refused for 45 seconds. The others only ever use a password.

const { account, auth, errors } = ar.shared

test('a new customer signs up, signs out and signs in with the password', async ({ page }) => {
  const phone = '+201000000001'
  const name = 'سارة محمود'
  await freePhone(phone)

  await open(page, `${WEB}/account`)
  await follow(page, account.guest.signIn)
  await enterPhone(page, phone)
  // A phone may drop the page while its owner reads the message.
  await expect(title(page, auth.code.title)).toBeVisible()
  await page.reload()
  await expect(title(page, auth.code.title)).toBeVisible()
  await enterCode(page)
  await expect(title(page, auth.profile.title)).toBeVisible()
  await enterProfile(page, name)

  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  await expect(page.getByText('+20 10 0000 0001')).toBeVisible()
  await expect(page).toHaveURL(`${WEB}/account`)

  await press(page, account.signOut)
  await expect(page.getByRole('heading', { name: account.guest.title, exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name, exact: true })).toBeHidden()

  await follow(page, account.guest.signIn)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
})

test('somebody who closed the page after the code goes on from the name', async ({ context, page }) => {
  const phone = '+201000000002'
  const name = 'محمد علي'
  await freePhone(phone)

  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterCode(page)
  await expect(title(page, auth.profile.title)).toBeVisible()
  await page.close()

  const later = await context.newPage()
  await open(later, `${WEB}/orders`)
  await follow(later, account.title)
  await expect(title(later, auth.profile.title)).toBeVisible()
  await enterProfile(later, name)
  await expect(later.getByRole('heading', { name, exact: true })).toBeVisible()
})

test('an unfinished number gets a code in another browser, not a password it never had', async ({ page }) => {
  const phone = '+201000000003'
  await seedUnfinishedAccount(phone)

  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await expect(title(page, auth.code.title)).toBeVisible()
  await enterCode(page)
  await expect(title(page, auth.profile.title)).toBeVisible()
})

test('a forgotten password is replaced, and the old one stops working', async ({ page }) => {
  const phone = '+201000000004'
  const name = 'منى حسن'
  const newPassword = 'laffa-e2e-new-password'
  await seedAccount({ phone, name })

  await open(page, `${WEB}/account`)
  await follow(page, account.guest.signIn)
  await enterPhone(page, phone)
  await press(page, auth.password.forgot)
  await expect(title(page, auth.forgot.title)).toBeVisible()
  await enterCode(page)
  await field(page, auth.newPassword.label).fill(newPassword)
  await press(page, auth.newPassword.submit)
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()

  await press(page, account.signOut)
  await follow(page, account.guest.signIn)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page.getByText(errors.wrong_password, { exact: true })).toBeVisible()
  await enterPassword(page, newPassword)
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
})

test('a suspended customer only sees that the account is suspended', async ({ page }) => {
  const phone = '+201100000001'
  await seedAccount({ phone, name: 'كريم سمير', status: 'suspended' })

  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, account.suspended.title)).toBeVisible()
  await expect(page).toHaveURL(`${WEB}/suspended`)

  await open(page, `${WEB}/account`)
  await expect(page).toHaveURL(`${WEB}/suspended`)
})

test('a partner is sent to the partners site and signed out', async ({ page }) => {
  const phone = '+201100000002'
  await seedAccount({ phone, name: 'محل النور', role: 'merchant' })

  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(title(page, ar.web.wrongApp.title)).toBeVisible()
  await expect(page).toHaveURL(`${WEB}/wrong-app`)
  const link = page.getByRole('link', { name: ar.web.wrongApp.openPartners, exact: true })
  await expect(link).toHaveAttribute('href', PARTNERS)

  await open(page, `${WEB}/account`)
  await expect(page.getByRole('heading', { name: account.guest.title, exact: true })).toBeVisible()
})
