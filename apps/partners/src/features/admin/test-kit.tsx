import type { Bootstrap } from '@laffa/web-core/lib/bootstrap'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'

import { getRouter } from '../../router'

// What the tests of every admin page share. Each of them has to mock the bootstrap and the client itself.

export const adminBootstrap: Bootstrap = {
  locale: 'en', supportPhone: '19000', settingsKnown: true, profileKnown: true,
  profile: { id: 'user-1', role: 'admin', status: 'active', fullName: 'Hoda', phone: '+201012345678', locale: 'en', inviteCode: 'HODA2345' },
}

/** A test sets it before it opens a page. */
export const screenSize = { isWide: true }

/** What jsdom does not have. */
export function stubBrowser() {
  window.scrollTo = () => {}
  Element.prototype.scrollIntoView = () => {}
  window.matchMedia = ((query: string) => ({
    matches: query.includes('min-width') && screenSize.isWide, media: query, addEventListener() {}, removeEventListener() {},
  })) as never
  vi.stubGlobal('ResizeObserver', class {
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
  return { path: () => router.state.location.pathname, href: () => router.state.location.href }
}

export type Reply = { status?: number; body?: unknown }
export const refuse = (message: string): Reply => ({ status: 400, body: { code: 'P0001', message } })

export const heading = (name: string, level?: number) => screen.findByRole('heading', { name, level })
export const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
/** A row of a list, which starts with this name. */
export const row = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
export const findRow = (name: string) => screen.findByRole('link', { name: new RegExp(`^${name}`) })
