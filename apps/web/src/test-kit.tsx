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

export type Reply = { status?: number; body?: unknown }
export type Request = { path: string; query: Record<string, string>; body: unknown }
type Answer = Reply | ((request: Request) => Reply | Promise<Reply>)

/** What the data API answers, by table or function. A test changes it, also while a page is open. */
export const network = {
  answers: {} as Record<string, Answer>,
  requests: [] as Request[],
}
/** Sent at once, and not tried again. */
export const refuse = (message = 'nothing_like_it'): Reply => ({ status: 400, body: { code: 'P0001', message } })

/** Call it before each test. */
export function resetBrowser(answers: Record<string, Answer> = {}) {
  network.answers = { governorates: { body: PLACES }, ...answers }
  network.requests = []
  document.cookie = 'laffa_place=; path=/; max-age=0'
  localStorage.clear()
  vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input)
    const request = {
      path: url.pathname.replace('/rest/v1/', ''),
      query: Object.fromEntries(url.searchParams),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
    }
    network.requests.push(request)
    const answer = network.answers[request.path] ?? { body: [] }
    const { status = 200, body } = typeof answer === 'function' ? await answer(request) : answer
    return Response.json(body, { status })
  })
}

/** What jsdom does not have. Call it once. */
export function stubBrowser() {
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.scrollTo = () => {}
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
