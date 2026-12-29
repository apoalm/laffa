import { createStubClient } from '@laffa/api/stub-client'
import type { SessionProfile } from '@laffa/shared'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import { getRouter } from './router'

// What the tests of the pages share. Each of them has to mock the bootstrap itself. The data comes from `network`.

export const customer: SessionProfile = {
  id: 'user-1', role: 'customer', status: 'active', fullName: 'Sara', phone: '+201012345678', locale: 'en', inviteCode: 'SARA2345',
}
export const bootstrapOf = (profile: SessionProfile | null, locale: Bootstrap['locale'] = 'en'): Bootstrap => ({
  locale, supportPhone: '19000', profile, settingsKnown: true, profileKnown: true,
})

const zone = (id: number, name: string, fee: number) => ({
  id, name_ar: `${name} ar`, name_en: name, delivery_fee_cents: fee, delivery_minutes: 20, is_active: true, position: id,
})
const center = (id: number, name: string, status: string, zones: object[] = []) => ({
  id, governorate_id: 1, name_ar: `${name} ar`, name_en: name, status, position: id, max_order_cents: 100_000, max_open_orders_per_driver: 2,
  max_open_now_jobs: 1, zones, center_sections: [],
})
/** As the data API sends them: a hidden center and a closed zone are not in it. */
export const PLACES = [
  {
    id: 1, name_ar: 'Assiut ar', name_en: 'Assiut', position: 1,
    centers: [center(7, 'El Qusiya', 'active', [zone(3, 'El Hamra', 1500), zone(4, 'El Gomhoreya', 2000)]), center(8, 'Manfalut', 'coming_soon')],
  },
  // Nothing to choose in it.
  { id: 2, name_ar: 'Minya ar', name_en: 'Minya', position: 2, centers: [] },
]

const section = (id: number, slug: string, name: string, more: object = {}) => ({
  id, slug, name_ar: `${name} ar`, name_en: name, kind: 'products', color: 'yellow', icon: 'utensils', is_returnable: false, allows_prescription: false,
  is_active: true, position: id, ...more,
})
export const SECTIONS = [
  section(1, 'restaurants', 'Restaurants'), section(2, 'pharmacies', 'Pharmacies', { color: 'teal', icon: 'pill', allows_prescription: true }),
  section(3, 'spices', 'Spices'), section(9, 'craftsmen', 'Home services', { kind: 'service' }),
]

/** 24 December 2026 is a Thursday. It is three in the afternoon in Cairo. */
export const NOW = Date.parse('2026-12-24T15:00:00+02:00')
const week = (opens_at: string, closes_at: string) => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, opens_at, closes_at }))
export const ALL_DAY = week('00:00:00', '00:00:00')
export const EVENING = week('17:00:00', '23:00:00')
export const UNTIL_FOUR = week('09:00:00', '16:00:00')
export const storeId = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`
export const store = (n: number, name: string, more: object = {}) => ({
  id: storeId(n), name, name_en: null, description: null, description_en: null, section_id: 1, logo_path: null, cover_path: null, min_order_cents: 0,
  is_paused: false, rating_avg: 4.5, rating_count: 10, hours: ALL_DAY, offers: [], ...more,
})
export const offer = (more: object = {}) => ({
  id: 'offer', target: 'store', product_id: null, category_id: null, discount_type: 'percent', percent: 20, amount_cents: null, min_order_cents: null,
  starts_at: '2026-12-20T00:00:00Z', ends_at: '2027-01-15T22:00:00Z', weekdays: null, daily_from: null, daily_to: null, is_active: true, stopped_at: null,
  ...more,
})

export const product = (id: string, name: string, category: string, more: object = {}) => ({
  id, store_id: storeId(1), category_id: category, name, name_en: null, image_path: null, sale_unit: 'piece', price_cents: 12_000, is_available: true,
  description: null, requires_prescription: false, position: 1, groups: [], ...more,
})
const option = (id: string, name: string, price_cents: number, more: object = {}) => ({
  id, name, name_en: null, price_cents, is_available: true, position: 1, ...more,
})
/** Two choices: a size that has to be chosen, and two extras at most. */
export const GROUPS = [
  { id: 'size', name: 'Size', name_en: null, min_select: 1, max_select: 1, position: 1, options: [option('small', 'Small', 0), option('large', 'Large', 1000)] },
  {
    id: 'extras', name: 'Extras', name_en: null, min_select: 0, max_select: 2, position: 2,
    options: [option('cheese', 'Cheese', 1500), option('tahini', 'Tahini', 500), option('salad', 'Salad', 500), option('gone', 'Pickles', 300, { is_available: false })],
  },
]
/** A store with a menu, for the page of a store. */
export const storeAnswers = (more: object = {}, products: { id: string; groups: unknown[] }[] = MENU) => ({
  stores: {
    body: [
      store(1, 'Grills', {
        phone: '01012345678', address: 'Army street', center: { id: 7, name_ar: 'El Qusiya ar', name_en: 'El Qusiya' }, section: SECTIONS[0],
        offers: [offer({ target: 'category', category_id: 'grills' })], ...more,
      }),
    ],
  },
  store_categories: { body: [{ id: 'grills', name: 'Grilled', name_en: null }, { id: 'drinks', name: 'Drinks', name_en: null }] },
  products: ({ query }: Request) => ({ body: query.id ? products.filter(({ id }) => query.id === `eq.${id}`) : products }),
})
export const MENU = [
  product('kofta', 'Kofta', 'grills', { groups: GROUPS }), product('chicken', 'Chicken', 'grills', { price_cents: 14_000 }),
  product('cola', 'Cola', 'drinks', { price_cents: 2000 }), product('ribs', 'Ribs', 'grills', { is_available: false }),
  product('tomato', 'Tomatoes', 'drinks', { sale_unit: 'kg', price_cents: 3550 }), product('pills', 'Pills', 'drinks', { requires_prescription: true }),
]
/** What quote_cart answers for a cart of 100 pounds, with these numbers in the place of its own. */
export const quote = (more: object = {}) => ({
  state: 'open', lines: [], items_original_cents: 10_000, items_discount_cents: 0, order_offer_id: null, offer_discount_cents: 0,
  items_total_cents: 10_000, delivery_fee_cents: 1500, total_cents: 11_500, min_order_cents: 0, max_order_cents: 100_000, is_below_min: false,
  is_over_max: false, next_offer: null, ...more,
})

export type Reply = { status?: number; body?: unknown }
export type Request = { method: string; path: string; query: Record<string, string>; body: unknown }
type Answer = Reply | ((request: Request) => Reply | Promise<Reply>)

/** What quote_order answers: the numbers of quote_cart, for somebody without a coupon and a balance. */
async function orderQuote(request: Request): Promise<Reply> {
  const answer = network.answers['rpc/quote_cart']
  const { body, ...rest } = typeof answer === 'function' ? await answer(request) : (answer ?? {})
  if (rest.status) return { ...rest, body }
  const { total_cents } = body as { total_cents: number }
  return { body: { coupon: null, wallet_balance_cents: 0, wallet_cents: 0, cash_due_cents: total_cents, ...(body as object) } }
}

/** What the data API answers, by table or function. A test changes it, also while a page is open. */
export const network = {
  answers: {} as Record<string, Answer>,
  requests: [] as Request[],
}
/** Sent at once, and not tried again. */
export const refuse = (message = 'nothing_like_it'): Reply => ({ status: 400, body: { code: 'P0001', message } })

async function reply(request: Request): Promise<Required<Pick<Reply, 'status'>> & Reply & { headers: Record<string, string> }> {
  network.requests.push(request)
  const answer = network.answers[request.path] ?? { body: [] }
  // The answers of Edge Functions are read by their type.
  return { status: 200, headers: { 'content-type': 'application/json' }, ...(typeof answer === 'function' ? await answer(request) : answer) }
}

/**
 * What a browser has that somebody signed in on, in front of the same network. A test mocks getBrowserClient
 * itself, and gives it this.
 */
export function deviceOf(userId: string | null) {
  const { client } = createStubClient(reply, userId)
  const channel = () => {
    const own: (typeof live.channels)[number] = { change() {}, status() {} }
    const fake = {
      on: (_: string, __: object, listener: () => void) => {
        // A change here is one of every table that the page listens to.
        const before = own.change
        own.change = () => (before(), listener())
        return fake
      },
      subscribe: (listener: (status: string) => void) => ((own.status = listener), live.channels.push(own), fake),
      own,
    }
    return fake
  }
  const removeChannel = async ({ own }: ReturnType<typeof channel>) => void live.channels.splice(live.channels.indexOf(own), 1)
  return Object.assign(client, { channel, removeChannel }) as unknown as typeof client
}
/** The realtime channels that are open. A test says what happens on them. */
export const live = { channels: [] as { change(): void; status(status: string): void }[] }

/** An address as the data API sends it. */
export const address = (id: string, label: string, more: object = {}) => ({
  id, label, zone_id: 3, street: 'Army street 14', landmark: null, floor: null, phone: '+201012345678', latitude: null, longitude: null,
  zone: { id: 3, name_ar: 'El Hamra ar', name_en: 'El Hamra', center_id: 7 }, ...more,
})
/** What was written, in its order. */
export const written = (path: string) => network.requests.filter((one) => one.path === path && one.method !== 'GET')

/** Call it before each test. */
export function resetBrowser(answers: Record<string, Answer> = {}) {
  network.answers = { governorates: { body: PLACES }, sections: { body: SECTIONS }, 'rpc/quote_cart': { body: quote() }, 'rpc/quote_order': orderQuote, ...answers }
  network.requests = []
  live.channels = []
  document.cookie = 'laffa_place=; path=/; max-age=0'
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input)
    const { status, body } = await reply({
      method: init?.method ?? 'GET',
      path: url.pathname.replace('/rest/v1/', ''),
      query: Object.fromEntries(url.searchParams),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    })
    return Response.json(body, { status })
  })
}

/** What jsdom does not have. Call it once. */
export function stubBrowser() {
  window.scrollTo = () => {}
  // New browsers answer with a promise, which an effect must not return.
  Element.prototype.scrollIntoView = (() => Promise.resolve()) as never
  Element.prototype.scrollTo = (() => Promise.resolve()) as never
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  vi.stubEnv('VITE_SUPABASE_URL', 'https://project.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
  vi.stubEnv('VITE_PARTNERS_URL', 'https://partners.laffa.test')
  vi.stubEnv('VITE_MEDIA_HOST', 'media.laffa.test')
}

/** What the visitor chose earlier. */
export const choosePlace = (centerId: number, zoneId?: number) => {
  document.cookie = `laffa_place=${centerId}.${zoneId ?? ''}; path=/`
}

export async function openPage(href: string) {
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return { router, href: () => router.state.location.href }
}

export const heading = (name: string | RegExp, level?: number) => screen.findByRole('heading', { name, level })
export const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
