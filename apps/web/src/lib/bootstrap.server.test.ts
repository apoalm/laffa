import { beforeEach, expect, it, vi } from 'vitest'

import { readBootstrap } from './bootstrap.server'

const server = vi.hoisted(() => ({
  getCookie: vi.fn<(name: string) => string | undefined>(),
  getCookies: vi.fn(() => ({})),
  setCookie: vi.fn(),
  setResponseHeader: vi.fn(),
}))
vi.mock('@tanstack/react-start/server', () => server)

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.unstubAllEnvs()
  vi.resetAllMocks()
  server.getCookies.mockReturnValue({})
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_SUPABASE_URL', 'http://supabase.test')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  vi.stubEnv('VITE_PARTNERS_URL', 'http://partners.test')
})

it('keeps every page out of shared caches', async () => {
  server.getCookie.mockReturnValue('en')
  fetchMock.mockResolvedValue(new Response('{"default_locale":"ar","support_phone":"19000"}'))
  await expect(readBootstrap()).resolves.toEqual({
    locale: 'en',
    supportPhone: '19000',
    profile: null,
    incomplete: false,
  })
  expect(server.getCookie).toHaveBeenCalledWith('laffa_locale')
  expect(server.setResponseHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
})

it('fails for a missing setting instead of treating it as an outage', () => {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  expect(() => readBootstrap()).toThrow(/VITE_SUPABASE_URL/)
})
