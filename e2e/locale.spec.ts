import { expect, type Page, test } from '@playwright/test'

import {
  applyAsMerchant,
  ar,
  en,
  enterCode,
  enterPassword,
  enterPhone,
  field,
  open,
  PARTNERS,
  press,
  seedAccount,
  seedUnfinishedAccount,
  title,
  WEB,
} from './helpers'

// The language button names the other language in that language, so its name is not in the texts.
const TO_ENGLISH = 'English'
const TO_ARABIC = 'العربية'

/** The tag as the server sent it, before any script. */
const htmlTag = (html: string) => /<html[^>]*>/.exec(html)?.[0]

const SITES = [
  { site: 'customer', url: WEB, hidden: false, arabic: ar.web.meta.title, english: en.web.meta.title },
  { site: 'partners', url: PARTNERS, hidden: true, arabic: ar.partners.meta.title, english: en.partners.meta.title },
]

for (const { site, url, hidden, arabic, english } of SITES) {
  test(`the server sends the ${site} site in Arabic, ${hidden ? 'hidden from' : 'open to'} search engines`, async ({
    request,
  }) => {
    const response = await request.get(`${url}/login`)
    const html = await response.text()
    expect(htmlTag(html)).toContain('lang="ar"')
    expect(htmlTag(html)).toContain('dir="rtl"')
    expect(html).toContain(`| ${arabic}</title>`)

    const robotsTag = /<meta name="robots"[^>]*>/.exec(html)?.[0]
    const robotsHeader = response.headers()['x-robots-tag']
    if (hidden) {
      expect(robotsTag).toContain('noindex')
      expect(robotsHeader).toContain('noindex')
    } else {
      expect(robotsTag).toBeUndefined()
      expect(robotsHeader).toBeUndefined()
    }
  })

  test(`the ${site} site stays in English after a reload`, async ({ page }) => {
    await open(page, `${url}/login`)
    await expect(title(page, ar.shared.auth.welcome.title)).toBeVisible()
    await press(page, TO_ENGLISH)
    await expect(title(page, en.shared.auth.welcome.title)).toBeVisible()

    const response = await page.reload()
    const html = (await response?.text()) ?? ''
    expect(htmlTag(html)).toContain('lang="en"')
    expect(htmlTag(html)).toContain('dir="ltr"')
    expect(html).toContain(`| ${english}</title>`)
    await expect(title(page, en.shared.auth.welcome.title)).toBeVisible()
  })
}

/** With the button of a page that comes before the account. Every other page shows what was chosen in the account. */
async function changeTo(page: Page, locale: 'ar' | 'en') {
  const button = page.getByRole('button', { name: locale === 'en' ? TO_ENGLISH : TO_ARABIC, exact: true })
  if ((await button.count()) > 0) return button.click()
  await page.context().addCookies([{ name: 'laffa_locale', value: locale, url: page.url() }])
  await page.reload()
}

/** Leaves the page in Arabic, as it was. */
async function expectNoSidewaysScroll(page: Page) {
  const root = page.locator('html')
  const hiddenWidth = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      const { scrollWidth, clientWidth } = document.documentElement
      return scrollWidth - clientWidth
    })

  await expect(root).toHaveAttribute('dir', 'rtl')
  expect(await hiddenWidth(), `${page.url()} in Arabic`).toBe(0)
  await changeTo(page, 'en')
  await expect(root).toHaveAttribute('dir', 'ltr')
  expect(await hiddenWidth(), `${page.url()} in English`).toBe(0)
  await changeTo(page, 'ar')
  await expect(root).toHaveAttribute('dir', 'rtl')
}

test.describe('on a phone 390 wide, nothing scrolls sideways', () => {
  test('on the pages of a guest', async ({ page }) => {
    const { account, auth, notFound } = ar.shared
    const pages = [
      [`${WEB}/`, auth.welcome.title],
      [`${WEB}/account`, account.title],
      [`${WEB}/login`, auth.welcome.title],
      [`${WEB}/wrong-app`, ar.web.wrongApp.title],
      [`${WEB}/nowhere`, notFound.title],
      [`${PARTNERS}/login`, auth.welcome.title],
      [`${PARTNERS}/wrong-app`, ar.partners.wrongApp.title],
    ] as const
    for (const [url, name] of pages) {
      await open(page, url)
      await expect(title(page, name)).toBeVisible()
      await expectNoSidewaysScroll(page)
    }
  })

  test('on the steps of a new account', async ({ page }) => {
    const { auth } = ar.shared
    const phone = '+201000000006'
    await seedUnfinishedAccount(phone)

    await open(page, `${PARTNERS}/login?step=phone`)
    await expect(title(page, auth.phone.title)).toBeVisible()
    await expectNoSidewaysScroll(page)
    await field(page, auth.phone.label).fill(phone)
    await press(page, auth.phone.submit)
    await expect(title(page, auth.code.title)).toBeVisible()
    await expectNoSidewaysScroll(page)
    await enterCode(page)
    await expect(title(page, auth.profile.title)).toBeVisible()
    await expectNoSidewaysScroll(page)
  })

  test('on the pages of an account with a long name', async ({ page }) => {
    const name = 'عبد الرحمن محمد عبد العزيز إبراهيم السيد مصطفى'
    const customer = { phone: '+201100000009', name }
    const merchant = { phone: '+201100000010', name, role: 'merchant', status: 'pending' } as const
    await seedAccount(customer)
    await seedAccount(merchant)

    await open(page, `${WEB}/login?redirect=/account`)
    await enterPhone(page, customer.phone)
    await expect(title(page, ar.shared.auth.password.title)).toBeVisible()
    await expectNoSidewaysScroll(page)
    await enterPassword(page)
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await expectNoSidewaysScroll(page)

    await open(page, `${PARTNERS}/login`)
    await enterPhone(page, merchant.phone)
    await enterPassword(page)
    await expect(title(page, ar.partners.application.titleStore)).toBeVisible()
    await expectNoSidewaysScroll(page)
    await applyAsMerchant(page, name)
    await expectNoSidewaysScroll(page)
  })
})
