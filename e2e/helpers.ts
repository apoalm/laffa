import { execFile } from 'node:child_process'
import { createECDH, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { type Browser, expect, type Page, type WebSocketRoute } from '@playwright/test'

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

type AccountChange = { role?: AppRole; status?: AccountStatus; full_name?: string; locale?: 'ar' | 'en' }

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

/** Calls the data API as the owner of an account, so the rules of the database apply. */
export async function callAs(phone: string) {
  const headers = { apikey: stack.publishableKey, 'Content-Type': 'application/json' }
  const signIn = await fetch(new URL('/auth/v1/token?grant_type=password', stack.apiUrl), {
    method: 'POST', headers, body: JSON.stringify({ phone, password: PASSWORD }),
  })
  const { access_token } = (await signIn.json()) as { access_token?: string }
  if (!access_token) throw new Error(`${phone} cannot sign in: HTTP ${signIn.status}`)
  return async (method: string, path: string, body?: object): Promise<unknown> => {
    const response = await fetch(new URL(`/rest/v1/${path}`, stack.apiUrl), {
      method, headers: { ...headers, Authorization: `Bearer ${access_token}`, Prefer: 'return=representation' }, body: body && JSON.stringify(body),
    })
    const text = await response.text()
    if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${text}`)
    return text ? JSON.parse(text) : null
  }
}

type NewMerchant = { phone: string; name: string; section?: string }

/** A merchant in El Qusiya whose application waits for an admin. Returns how to call the data API as them. */
export async function seedApplicant({ phone, name, section = 'restaurants' }: NewMerchant) {
  await seedAccount({ phone, name, role: 'merchant', status: 'pending' })
  const call = await callAs(phone)
  const idOf = async (path: string) => ((await call('GET', `${path}&select=id&limit=1`)) as { id: number }[])[0]?.id
  const center = await idOf('centers?slug=eq.el-qusiya')
  await call('POST', 'rpc/submit_partner_application', {
    p_center_id: center,
    p_section_id: await idOf(`sections?slug=eq.${section}`),
    p_zone_id: await idOf(`zones?center_id=eq.${center}&is_active=eq.true&order=position`),
    p_store_name: name, p_store_phone: '0882345678', p_store_address: 'شارع الجيش',
  })
  return call
}

/** A merchant who was approved, with a store that is still empty. */
export async function seedMerchant(merchant: NewMerchant) {
  const call = await seedApplicant(merchant)
  await changeAccount(merchant.phone, { status: 'active' })
  return call
}

const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens_at: '00:00', closes_at: '00:00' }))

export type Call = Awaited<ReturnType<typeof seedMerchant>>

export async function addItem(call: Call, categoryId: string, name: string, cents: number, more: object = {}) {
  return (await call('POST', 'rpc/save_product', {
    p_id: null, p_updated_at: null, p_category_id: categoryId, p_name: name, p_name_en: null, p_description: null, p_image_path: null,
    p_sale_unit: 'piece', p_price_cents: cents, p_is_available: true, p_requires_prescription: false, p_groups: [], ...more,
  })) as string
}

/** What a merchant who has worked for a while has: hours, two categories and three items. */
export async function openStore(phone: string, name: string, section?: string) {
  const call = await seedMerchant({ phone, name, section })
  await call('POST', 'rpc/save_store_hours', { p_hours: everyDay })
  const [store] = (await call('GET', `stores?select=id&name=eq.${encodeURIComponent(name)}&order=created_at.desc&limit=1`)) as { id: string }[]
  const [grills, drinks] = (await call('POST', 'store_categories', [
    { store_id: store!.id, name: 'مشويات', position: 1 }, { store_id: store!.id, name: 'مشروبات', position: 2 },
  ])) as { id: string }[]
  const size = {
    name: 'الحجم', min_select: 1, max_select: 1,
    options: [{ name: 'صغير', price_cents: 0, is_available: true }, { name: 'كبير', price_cents: 2000, is_available: true }],
  }
  const extras = { name: 'إضافات', min_select: 0, max_select: 2, options: [{ name: 'طحينة', price_cents: 500, is_available: true }, { name: 'سلطة', price_cents: 1000, is_available: false }] }
  const kofta = await addItem(call, grills!.id, 'كفتة مشوية', 12000, { p_groups: [size, extras], p_description: 'كفتة بلدي على الفحم، ومعاها عيش وطحينة وسلطة.' })
  await addItem(call, grills!.id, 'كباب', 48000, { p_sale_unit: 'kg' })
  await addItem(call, drinks!.id, 'ليمون بالنعناع', 2500, { p_is_available: false })
  return { call, storeId: store!.id, grills: grills!.id, kofta }
}

/** An offer on the whole store, as a merchant saves it. */
export const discount = (storeId: string, more: object = {}) => ({
  store_id: storeId, target: 'store', discount_type: 'percent', percent: 20, starts_at: '2020-01-01T00:00:00Z', ends_at: '2099-01-01T00:00:00Z', ...more,
})

async function idsOf(call: Call) {
  const idOf = async (path: string) => ((await call('GET', `${path}&select=id&limit=1`)) as { id: number }[])[0]!.id
  const center = await idOf('centers?slug=eq.el-qusiya')
  return { center, zone: await idOf(`zones?center_id=eq.${center}&name_en=eq.El%20Hamra`) }
}
/** The cookie of somebody who chose El Hamra in El Qusiya. */
export async function placeOf(call: Call) {
  const { center, zone } = await idsOf(call)
  return `${center}.${zone}`
}

/** A customer with an address in El Hamra. Returns how to call the data API as them. */
export async function seedCustomer({ phone, name }: { phone: string; name: string }) {
  await seedAccount({ phone, name })
  const call = await callAs(phone)
  const { zone } = await idsOf(call)
  await call('POST', 'customer_addresses', { label: 'البيت', zone_id: zone, street: 'شارع الجيش بيت 14', landmark: 'جنب صيدلية النور', phone })
  return call
}

/** An admin, for what only they may do. Returns how to call the data API as them. */
export async function seedAdmin(phone: string) {
  await seedAccount({ phone, name: 'أدمن الرحلة', role: 'admin' })
  return callAs(phone)
}

/** A private photo of whoever `call` is, as if it had arrived on bunny.net. */
export async function seedPhoto(call: Call, kind: string) {
  const { path } = (await call('POST', 'rpc/create_media', { p_kind: kind, p_content_type: 'image/webp', p_size_bytes: 1 })) as { path: string }
  await callAsAdmin('POST', '/rest/v1/rpc/confirm_media', { p_path: path })
  return path
}

type NewDriver = { phone: string; name: string; admin: Call; /** The first moment with fees. */ freeUntil?: string }

/** A driver of El Qusiya who was approved, and pays no fees unless a test says so. Returns how to call the data API as them. */
export async function seedDriver({ phone, name, admin, freeUntil = '2099-02-24T21:59:59Z' }: NewDriver) {
  await seedAccount({ phone, name, role: 'driver', status: 'pending' })
  const call = await callAs(phone)
  const { center } = await idsOf(call)
  const photo = (kind: string) => seedPhoto(call, kind)
  await call('POST', 'rpc/submit_partner_application', {
    p_center_id: center, p_id_card_front_path: await photo('id_card'), p_id_card_back_path: await photo('id_card'), p_selfie_path: await photo('selfie'),
  })
  await changeAccount(phone, { status: 'active' })
  const [me] = (await call('GET', `profiles?select=id&phone=eq.${encodeURIComponent(phone)}`)) as { id: string }[]
  await admin('POST', 'rpc/set_partner_terms', { p_profile_id: me!.id, p_center_id: center, p_free_until: freeUntil })
  return call
}

type NewCraftsman = { phone: string; name: string; admin: Call; /** Their slugs. */ trades: readonly string[] }

/** A craftsman of El Qusiya whom an admin approved, with the free months that begin then. Returns how to call the data API as them. */
export async function seedCraftsman({ phone, name, admin, trades }: NewCraftsman) {
  await seedAccount({ phone, name, role: 'craftsman', status: 'pending' })
  const call = await callAs(phone)
  const { center } = await idsOf(call)
  const chosen = (await call('GET', `trades?select=id&slug=in.(${trades.join()})`)) as { id: number }[]
  const photo = (kind: string) => seedPhoto(call, kind)
  await call('POST', 'rpc/submit_partner_application', {
    p_center_id: center, p_trade_ids: chosen.map(({ id }) => id), p_id_card_front_path: await photo('id_card'), p_id_card_back_path: await photo('id_card'),
    p_selfie_path: await photo('selfie'), p_photo_path: await photo('craftsman_photo'),
  })
  const [me] = (await admin('GET', `partner_applications?select=profile_id,submitted_at,profile:profiles!partner_applications_profile_id_fkey!inner(phone)&profile.phone=eq.${encodeURIComponent(phone)}`)) as { profile_id: string; submitted_at: string }[]
  await admin('POST', 'rpc/review_partner', { p_profile_id: me!.profile_id, p_submitted_at: me!.submitted_at, p_approve: true })
  return { call, id: me!.profile_id }
}

/** An order out of the items of the store, for tests that are not about ordering. The functions of test-orders.sql make it. */
export async function createTestOrder(merchant: string, customer: string) {
  return (await callAsAdmin('POST', '/rest/v1/rpc/create_test_order', { p_merchant_phone: merchant, p_customer_phone: customer })) as number
}

/** Moves an order for tests that are not about its driver, who is needed for the first of their steps. */
export async function moveTestOrder(number: number, status: string, driver?: string) {
  await callAsAdmin('POST', '/rest/v1/rpc/move_test_order', { p_number: number, p_status: status, p_driver_phone: driver })
}

/** Moves what a store delivered this month to the last one, and issues the statements that are missing. */
export async function closeTestMonth(merchant: string) {
  await callAsAdmin('POST', '/rest/v1/rpc/close_test_month', { p_merchant_phone: merchant })
}

/** Runs the real script. Rejects if it fails. */
function runScript(name: string, ...args: string[]) {
  const script = fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url))
  return promisify(execFile)(process.execPath, [script, ...args], {
    env: { ...process.env, SUPABASE_URL: stack.apiUrl, SUPABASE_SECRET_KEY: stack.secretKey },
  })
}
export const grantAdmin = (phone: string) => runScript('grant-admin', phone)
/** The subscription of a craftsman ends in some days, or is renewed or stopped now. Returns what the script says. */
export const endSubscription = async (phone: string, days: number) => (await runScript('test-order', 'subscription', phone, String(days))).stdout.trim()

// Notifications

/** One message for one device, as the Edge Function gets it. */
export type PushRow = { endpoint: string; locale: 'ar' | 'en'; role: string; kind: string; subject_id: string | null; details: object }

/** Everything that waits, in the place of the Edge Function. Nobody gets it again. */
export async function takePushes() {
  return (await callAsAdmin('POST', '/rest/v1/rpc/take_push_messages', { p_limit: 1000 })) as PushRow[]
}

/** Who the sites under test ask the browser to subscribe to. Nobody has the other half of this key. */
export const PUSH_KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'

const AGENTS = {
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  computer: null,
}
type FakePush = {
  device?: keyof typeof AGENTS
  isBlocked?: boolean
  /** The phone of the account that turned it on here during an earlier visit. */
  isOnFor?: string
}
const prepared = new WeakSet<Page>()

/**
 * A browser under test cannot subscribe: that takes the service of its maker. This stands in for that one call, from
 * the next page on. The rest is real: the worker, the permission and what the database keeps. The page has to be on
 * the site already. Returns the address of the device.
 */
export async function fakePush(page: Page, { device = 'computer', isBlocked = false, isOnFor }: FakePush = {}) {
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${randomUUID()}`
  const keys = { p256dh: createECDH('prime256v1').generateKeys('base64url'), auth: randomBytes(16).toString('base64url') }
  const owner = isOnFor && ((await callAsAdmin('GET', `${profileOf(isOnFor)}&select=id`)) as { id: string }[])[0]!.id
  await page.context().grantPermissions(['notifications'], { origin: new URL(page.url()).origin })
  if (!prepared.has(page)) {
    prepared.add(page)
    await page.addInitScript(() => {
      const { agent, isBlocked, ...device } = JSON.parse(localStorage.getItem('e2e-device') ?? '{}') as { agent?: string; isBlocked?: boolean; endpoint?: string; keys?: object }
      if (!device.endpoint) return
      const own = (target: object, name: string, value: unknown) => Object.defineProperty(target, name, { configurable: true, value })
      if (agent) own(navigator, 'userAgent', agent)
      if (agent?.includes('iPhone')) own(navigator, 'standalone', false)
      if (isBlocked) own(Notification, 'permission', 'denied')
      const current = () => {
        const key = localStorage.getItem('e2e-subscription')
        const bytes = key && Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0)).buffer
        return bytes && { endpoint: device.endpoint, options: { applicationServerKey: bytes }, toJSON: () => device, unsubscribe: async () => (localStorage.removeItem('e2e-subscription'), true) }
      }
      Object.assign(PushManager.prototype, {
        getSubscription: async () => current() || null,
        subscribe: async ({ applicationServerKey }: { applicationServerKey: string }) => (localStorage.setItem('e2e-subscription', applicationServerKey), current()),
      })
    })
  }
  await page.evaluate(
    ([device, owner, key]) => {
      for (const name of ['e2e-subscription', 'laffa-push-owner', 'laffa-push-later']) localStorage.removeItem(name)
      localStorage.setItem('e2e-device', device)
      if (!owner) return
      localStorage.setItem('laffa-push-owner', owner)
      localStorage.setItem('e2e-subscription', key)
    },
    [JSON.stringify({ endpoint, keys, agent: AGENTS[device], isBlocked }), owner ?? '', PUSH_KEY] as const,
  )
  // A subscription belongs to a worker, and that is real.
  if (owner) await page.evaluate(async () => void (await navigator.serviceWorker.register('/sw.js'), await navigator.serviceWorker.ready))
  return endpoint
}

/** Opens another tab in front of this page. Playwright makes every page believe that somebody looks at it, unless told otherwise. */
export async function lookAway(page: Page) {
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setFocusEmulationEnabled', { enabled: false })
  const other = await page.context().newPage()
  await other.bringToFront()
}

/** Hands a message to the worker of this page, as the service of the browser does after it was decrypted. */
export async function deliverPush(page: Page, data: object) {
  const { origin } = new URL(page.url())
  const session = await page.context().newCDPSession(page)
  const registration = new Promise<string>((resolve) =>
    session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const own = registrations.find((one) => one.scopeURL.startsWith(origin) && !one.isDeleted)
      if (own) resolve(own.registrationId)
    }),
  )
  await session.send('ServiceWorker.enable')
  await session.send('ServiceWorker.deliverPushMessage', { origin, registrationId: await registration, data: JSON.stringify(data) })
  await session.detach()
  // Whoever asks Chrome for its notifications before it has drawn a new one makes it forget that one. Nobody does that but
  // a test: of 79 tries 5 were lost, and none of 173 with a pause. The worker itself waits half a second for a page.
  await page.waitForTimeout(1200)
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

export const PHONE = { width: 390, height: 844 }
export const LAPTOP = { width: 1280, height: 800 }
/** The narrowest window that has the column at the side. */
export const NARROW = { width: 1024, height: 768 }
export const fill = (text: string, values: Record<string, string | number>) => text.replace(/{{(\w+)}}/g, (_, name: string) => String(values[name]))

/** What does not fit on the screen, in words. */
export const layoutProblems = (page: Page) =>
  page.evaluate(() => {
    const { clientWidth, scrollWidth, scrollHeight } = document.documentElement
    const found: string[] = []
    if (scrollWidth > clientWidth) found.push(`the page is ${scrollWidth - clientWidth}px wider than the screen`)
    if (clientWidth >= 1024 && scrollHeight > innerHeight) found.push(`the whole page scrolls by ${scrollHeight - innerHeight}px`)
    for (const part of document.querySelectorAll<HTMLElement>('main button, main a, main dd, [role=dialog] button, [role=dialog] a')) {
      const box = part.getBoundingClientRect()
      // Chips may scroll sideways.
      if (box.width < 2 || part.closest('[aria-hidden=true]') || part.matches('[role=radio]')) continue
      const name = part.getAttribute('aria-label') ?? part.textContent
      if (box.left < -1 || box.right > clientWidth + 1) found.push(`outside: ${name}`)
      // A number is as long as it is, however narrow its card gets.
      const card = part.matches('a[href^="tel:"]') && part.parentElement?.getBoundingClientRect()
      if (card && (box.left < card.left - 1 || box.right > card.right + 1)) found.push(`outside its card: ${name}`)
    }
    return found
  })

/** What the console says about a page, except for photos: CI has no bunny.net. */
export function listen(page: Page) {
  const said: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) said.push(message.text())
  })
  page.on('pageerror', (error) => said.push(error.message))
  return said
}

/** The title of a screen. */
export const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true })
export const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
export const follow = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).click()

/** A link of the navigation, whose name goes on with a number when something waits there. */
export const navLink = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}( ?\\d|$)`) })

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

/** The engine of Safari. */
const isWebKit = (page: Page) => page.context().browser()?.browserType().name() === 'webkit'

/**
 * The sites are built as for production, where their cookies are only for https. Chromium makes an exception for
 * localhost and WebKit does not, so there the cookies lose that word. Call it before the page is opened.
 */
export async function keepCookies(page: Page) {
  if (!isWebKit(page)) return
  await page.addInitScript(() => {
    const { get, set } = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')!
    Object.defineProperty(Document.prototype, 'cookie', { configurable: true, get, set(text: string) { set!.call(this, text.replace(/;\s*secure/i, '')) } })
  })
}

/**
 * Lets a test cut the connection of a page as a phone loses it. setOffline alone only pauses an open WebSocket, which
 * brings what it missed as soon as the page is back. Call it on a page of the site, and open the page again after it.
 */
export async function breakable(page: Page) {
  const sockets: WebSocketRoute[] = []
  await page.routeWebSocket(/\/realtime\//, (socket) => {
    socket.connectToServer()
    sockets.push(socket)
  })
  return {
    async cut() {
      // Otherwise nothing was cut, and the test would prove nothing.
      await expect.poll(() => sockets.length, 'open realtime connections').toBeGreaterThan(0)
      await page.context().setOffline(true)
      await Promise.all(sockets.splice(0).map((socket) => socket.close()))
    },
    mend: () => page.context().setOffline(false),
  }
}

/** A partner at their own device. */
export async function signInPartner(browser: Browser, phone: string, viewport = PHONE) {
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  await keepCookies(page)
  await fakeUploads(page)
  // CI has no bunny.net.
  await page.route('https://media.laffa.test/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 5"><path fill="teal" d="M0 0h8v5H0z"/></svg>' }),
  )
  await open(page, `${PARTNERS}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  return page
}

/** A customer at a laptop, who has chosen the town of a store. */
export async function customerAt(browser: Browser, call: Call, phone: string) {
  const context = await browser.newContext({ viewport: LAPTOP })
  await context.addCookies([{ name: 'laffa_place', value: await placeOf(call), url: WEB }])
  const page = await context.newPage()
  await open(page, `${WEB}/login`)
  await enterPhone(page, phone)
  await enterPassword(page)
  await expect(page).not.toHaveURL(/login/)
  return page
}

/** Opens a page, and waits until its bell knows how many are new. Before that it has no number, as if there was nothing. */
export async function openCounted(page: Page, url: string) {
  const counted = page.waitForResponse((answer) => answer.url().includes('/rest/v1/notifications?'))
  await open(page, url)
  await counted
}

/** The bell with so many new: a button on a wide screen, and a link on a phone. */
export function bell(page: Page, count = 0, words = ar) {
  const { common, notifications } = words.shared
  const name = { name: count > 0 ? fill(notifications.bell, { number: count }) : common.notifications, exact: true }
  return page.getByRole('button', name).or(page.getByRole('link', name))
}

// The partner application

const { application } = ar.partners

type Upload = { kind: string; type: string; bytes: Buffer }

/** The parts of the form that upload-media gets. */
function readUpload(body: Buffer): Upload {
  // Latin-1 keeps one character for each byte, so the positions stay right.
  const text = body.toString('latin1')
  const boundary = text.slice(0, text.indexOf('\r\n'))
  const [kind, file] = ['kind', 'file'].map((name) => {
    const head = text.indexOf(`name="${name}"`)
    const start = text.indexOf('\r\n\r\n', head) + 4
    return { headers: text.slice(head, start), start, end: text.indexOf(`\r\n${boundary}`, start) }
  })
  if (!kind || !file) throw new Error('The upload has no kind or no file.')
  return {
    kind: text.slice(kind.start, kind.end),
    type: /content-type: (\S+)/i.exec(file.headers)?.[1] ?? '',
    bytes: body.subarray(file.start, file.end),
  }
}

/**
 * Playwright cannot see what is in an upload of WebKit. So there the browser sends it to a server of its own, for
 * real. That also proves that Safari sends the photo at all. Returns the address of the server.
 */
async function receiveUploads(page: Page, store: (body: Buffer, head: IncomingHttpHeaders) => Promise<{ status: number; json: object }>, headers: Record<string, string>) {
  const server = createServer((request, response) => {
    const parts: Buffer[] = []
    request.on('data', (part: Buffer) => parts.push(part))
    request.on('end', () => {
      // The browser asks first whether it may send the headers.
      if (request.method === 'OPTIONS') return response.writeHead(204, headers).end()
      void store(Buffer.concat(parts), request.headers).then(({ status, json }) => response.writeHead(status, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify(json)))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  page.context().on('close', () => server.close())
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
}

/**
 * CI has no bunny.net and no Edge Functions. This stands in for upload-media: the database still decides
 * who may upload what, and only the storage is missing. Returns what the browser sent, as it arrives.
 */
export async function fakeUploads(page: Page): Promise<Upload[]> {
  const uploads: Upload[] = []
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info' }
  const store = async (body: Buffer, { authorization = '', apikey = '' }: IncomingHttpHeaders) => {
    const upload = readUpload(body)
    const reserved = await fetch(new URL('/rest/v1/rpc/create_media', stack.apiUrl), {
      method: 'POST',
      headers: { authorization, apikey: String(apikey), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kind: upload.kind, p_content_type: upload.type, p_size_bytes: upload.bytes.length }),
    })
    const media = (await reserved.json()) as { path: string; message?: string }
    if (!reserved.ok) return { status: 403, json: { code: media.message } }
    await callAsAdmin('POST', '/rest/v1/rpc/confirm_media', { p_path: media.path })
    uploads.push(upload)
    return { status: 200, json: { path: media.path } }
  }
  const server = isWebKit(page) ? await receiveUploads(page, store, headers) : null
  await page.route('**/functions/v1/upload-media', async (route) => {
    if (server) return route.continue({ url: server })
    const request = route.request()
    const { status, json } = await store(request.postDataBuffer() ?? Buffer.alloc(0), await request.allHeaders())
    await route.fulfill({ status, headers, json })
  })
  const picture = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 5"><path fill="teal" d="M0 0h8v5H0z"/></svg>'
  await page.route('**/functions/v1/signed-media-url', (route) =>
    route.fulfill({ headers, json: { url: `data:image/svg+xml,${encodeURIComponent(picture)}`, expiresAt: 0 } }),
  )
  return uploads
}

/** A made-up photo, as large as one from a phone. */
export async function makePhoto(page: Page, width = 3000, height = 2000) {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
      const context = canvas.getContext('2d')!
      context.fillStyle = 'teal'
      context.fillRect(0, 0, w!, h!)
      return canvas.toDataURL('image/png').split(',')[1]!
    },
    [width, height],
  )
  return { name: 'card.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') }
}

export async function chooseFrom(page: Page, label: string, option: string) {
  await press(page, label)
  await page.getByRole('dialog').getByText(option, { exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

export const EL_QUSIYA = 'القوصية، أسيوط'

/** From the empty form to the page that says to wait. */
export async function applyAsDriver(page: Page) {
  await expect(title(page, application.title)).toBeVisible()
  await chooseFrom(page, application.center.label, EL_QUSIYA)
  const photo = await makePhoto(page)
  const { front, back, selfie } = application.photos
  for (const [index, label] of [front, back, selfie].entries()) {
    await page.getByLabel(new RegExp(`^${label}`)).setInputFiles(photo)
    await expect(page.getByText(ar.shared.upload.done, { exact: true })).toHaveCount(index + 1)
  }
  await press(page, application.submit)
  await expect(title(page, ar.partners.pending.title)).toBeVisible()
}

/** The same for a merchant, who sends no photos. */
export async function applyAsMerchant(page: Page, store: string) {
  await expect(title(page, application.titleStore)).toBeVisible()
  await field(page, application.store.name).fill(store)
  await field(page, application.store.phone).fill('٠٨٨ ٢٣٤ ٥٦٧٨')
  await chooseFrom(page, application.center.label, EL_QUSIYA)
  await chooseFrom(page, application.store.section, 'مطاعم')
  await chooseFrom(page, application.place.zone, 'الحمراء')
  await field(page, application.place.address).fill('شارع الجيش')
  await press(page, application.submit)
  await expect(title(page, ar.partners.pending.title)).toBeVisible()
}
