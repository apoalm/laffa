import { beforeEach, expect, it, vi } from 'vitest'

import { readBootstrap } from './bootstrap.server'

const server = vi.hoisted(() => ({
  getCookie: vi.fn<(name: string) => string | undefined>(),
  getCookies: vi.fn(() => ({})),
  setCookie: vi.fn(),
  setResponseHeader: vi.fn(),
}))
vi.mock('@tanstack/react-start/server', () => server)

const config = { url: 'http://supabase.test', publishableKey: 'sb_publishable_test', cookieName: 'laffa-test-auth' }
const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.resetAllMocks()
  server.getCookies.mockReturnValue({})
  vi.stubGlobal('fetch', fetchMock)
})

it('keeps every page out of shared caches', async () => {
  server.getCookie.mockReturnValue('en')
  fetchMock.mockResolvedValue(new Response('{"default_locale":"ar","support_phone":"19000"}'))
  await expect(readBootstrap(() => config)).resolves.toEqual({
    locale: 'en',
    supportPhone: '19000',
    profile: null,
    incomplete: false,
  })
  expect(server.getCookie).toHaveBeenCalledWith('laffa_locale')
  expect(server.setResponseHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store')
})

it('fails for a missing setting instead of treating it as an outage', () => {
  const missing = () => {
    throw new Error('VITE_SUPABASE_URL')
  }
  expect(() => readBootstrap(missing)).toThrow(/VITE_SUPABASE_URL/)
})
