import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { expect, type Page } from '@playwright/test'

import type partnersTexts from '../apps/partners/src/i18n/ar.json'
import type webTexts from '../apps/web/src/i18n/ar.json'
import type { AccountStatus, AppRole } from '../packages/shared/src/access'
import type sharedTexts from '../packages/shared/src/i18n/ar.json'

export const WEB = 'http://localhost:3000'
export const PARTNERS = 'http://localhost:3001'

// The local stack

/** From `supabase status -o env`. Never print the keys. */
function readStack() {
  const { API_URL = '', PUBLISHABLE_KEY = '', SECRET_KEY = '' } = process.env
  const host = URL.parse(API_URL)?.hostname
  // The tests delete accounts and change roles.
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error('API_URL must be a local address.')
  if (!PUBLISHABLE_KEY || !SECRET_KEY) throw new Error('PUBLISHABLE_KEY or SECRET_KEY is missing.')
  return { apiUrl: API_URL, publishableKey: PUBLISHABLE_KEY, secretKey: SECRET_KEY }
}

export const stack = readStack()

/** Uses fetch and not Playwright, whose trace would record the secret key. */
async function callAsAdmin(method: string, path: string, body?: object): Promise<unknown> {
  const response = await fetch(new URL(path, stack.apiUrl), {
    method,
    headers: { apikey: stack.secretKey, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(15_000),
  })
  // The login is already gone.
  if (method === 'DELETE' && response.status === 404) return null
  const text = await response.text()
  if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${text}`)
  return text ? JSON.parse(text) : null
}

const profileOf = (phone: string) => `/rest/v1/profiles?phone=eq.${encodeURIComponent(phone)}`

/** Lets a number sign up again and get a code at once, so a retried test starts like the first try. */
export async function freePhone(phone: string) {
  const profiles = (await callAsAdmin('GET', `${profileOf(phone)}&select=id`)) as { id: string }[]
  for (const { id } of profiles) await callAsAdmin('DELETE', `/auth/v1/admin/users/${id}`)
}

type AccountChange = { role?: AppRole; status?: AccountStatus; full_name?: string }

/** What an admin does in the dashboard later, such as approving a partner. */
export async function changeAccount(phone: string, change: AccountChange) {
  const changed = (await callAsAdmin('PATCH', profileOf(phone), change)) as unknown[]
  expect(changed, `accounts with the phone ${phone}`).toHaveLength(1)
}

export const PASSWORD = 'laffa-e2e-password'

type Registered = { phone: string; name: string; role?: AppRole; status?: Exclude<AccountStatus, 'incomplete'> }

/** An account that finished its registration earlier, with PASSWORD. */
export async function seedAccount({ phone, name, role = 'customer', status = 'active' }: Registered) {
  await freePhone(phone)
  await callAsAdmin('POST', '/auth/v1/admin/users', { phone, password: PASSWORD, phone_confirm: true })
  await changeAccount(phone, { role, status, full_name: name })
}

/** An account whose owner left after the code, before choosing a name and a password. */
export async function seedUnfinishedAccount(phone: string) {
  await freePhone(phone)
  await callAsAdmin('POST', '/auth/v1/admin/users', { phone, phone_confirm: true })
}

/** Runs the real script. Rejects if it fails. */
export async function grantAdmin(phone: string) {
  const script = fileURLToPath(new URL('../scripts/grant-admin.mjs', import.meta.url))
  return promisify(execFile)(process.execPath, [script, phone], {
    env: { ...process.env, SUPABASE_URL: stack.apiUrl, SUPABASE_SECRET_KEY: stack.secretKey },
  })
}

// Texts

function readTexts(locale: 'ar' | 'en') {
  const read = (folder: string) =>
    JSON.parse(readFileSync(new URL(`../${folder}/src/i18n/${locale}.json`, import.meta.url), 'utf8'))
  return {
    shared: read('packages/shared') as typeof sharedTexts,
    web: read('apps/web') as typeof webTexts,
    partners: read('apps/partners') as typeof partnersTexts,
  }
}

export const ar = readTexts('ar')
export const en = readTexts('en')

// What a person sees and does

/** The title of a screen. */
export const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })
export const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
export const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click()

/** The server sends the page before its script runs, and a press before that does nothing. */
async function waitUntilReady(page: Page) {
  await page.waitForFunction(() => {
    const main = document.querySelector('main')
    return main !== null && Object.keys(main).some((key) => key.startsWith('__reactProps'))
  })
}

export async function open(page: Page, url: string) {
  await page.goto(url)
  await waitUntilReady(page)
}

const { auth } = ar.shared

/** From the first screen of the sign-in page. The number is typed as people write it. */
export async function enterPhone(page: Page, phone: string) {
  await press(page, auth.welcome.signIn)
  await field(page, auth.phone.label).fill(phone.replace('+20', '0'))
  await press(page, auth.phone.submit)
}

/** Every test number of supabase/config.jsonc has this code. */
export async function enterCode(page: Page) {
  await field(page, auth.code.title).fill('123456')
  await press(page, auth.code.submit)
}

export async function enterPassword(page: Page, password = PASSWORD) {
  await expect(title(page, auth.password.title)).toBeVisible()
  await field(page, auth.password.label).fill(password)
  await press(page, auth.password.submit)
}

/** The last step of a new account. */
export async function enterProfile(page: Page, name: string) {
  await field(page, auth.profile.name).fill(name)
  await field(page, auth.password.label).fill(PASSWORD)
  await press(page, auth.profile.submit)
}
