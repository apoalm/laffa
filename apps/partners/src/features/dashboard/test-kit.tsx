import type { AppRole } from '@laffa/shared'
import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import { getRouter } from '../../router'

// What the tests of the pages of both dashboards share. Each of them has to mock the bootstrap and the client itself.

export const bootstrapFor = (role: AppRole): Bootstrap => ({
  locale: 'en', supportPhone: '19000', settingsKnown: true, profileKnown: true,
  profile: { id: 'user-1', role, status: 'active', fullName: 'Hoda', phone: '+201012345678', locale: 'en', inviteCode: 'HODA2345' },
})
export const adminBootstrap = bootstrapFor('admin')

/** A test sets it before it opens a page. */
export const screenSize = { isWide: true, /** A small laptop: a list and a panel, and no room for two columns in it. */ isSmall: false }
const listeners = new Set<() => void>()
/** Changes it while a page is open, as when a window is made smaller or a tablet is turned. */
export const resize = (isWide: boolean) =>
  act(() => {
    screenSize.isWide = isWide
    listeners.forEach((listener) => listener())
  })

/** What jsdom does not have. */
export function stubBrowser() {
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia = ((query: string) => ({
    get matches() {
      return query.includes('min-width') && screenSize.isWide && !(screenSize.isSmall && query.includes('80rem'))
    },
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  })) as never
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
  vi.stubEnv('VITE_WEB_URL', 'https://laffa.test')
  vi.stubEnv('VITE_MEDIA_HOST', 'cdn.laffa.test')
}

export async function openPage(href: string) {
  const router = getRouter()
  router.update({ ...router.options, history: createMemoryHistory({ initialEntries: [href] }) })
  await act(async () => void render(<RouterProvider router={router} />, { container: document }))
  return {
    path: () => router.state.location.pathname,
    href: () => router.state.location.href,
    /** Leaves the page without a press on it. */
    go: (to: string) => router.navigate({ href: to }),
  }
}

export type Reply = { status?: number; body?: unknown }
export const refuse = (message: string): Reply => ({ status: 400, body: { code: 'P0001', message } })

export const heading = (name: string, level?: number) => screen.findByRole('heading', { name, level })
export const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
/** A row of a list, which starts with this name. */
export const row = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
export const findRow = (name: string) => screen.findByRole('link', { name: new RegExp(`^${name}`) })
