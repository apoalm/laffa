import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readBootstrap } from './bootstrap.server'

const server = vi.hoisted(() => ({
  getCookie: vi.fn<(name: string) => string | undefined>(),
  getCookies: vi.fn(() => ({})),
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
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
    settingsKnown: true,
    profileKnown: true,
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

describe('a stored session', () => {
  const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const expires = Math.floor(Date.now() / 1000)
  function store(secondsLeft: number) {
    const token = `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: 'user-1', exp: expires + secondsLeft })}.c2ln`
    const session = { access_token: token, refresh_token: 'r', expires_at: expires + secondsLeft, user: { id: 'user-1' } }
    const value = `base64-${base64(session)}`
    // A long one is stored in parts.
    server.getCookies.mockReturnValue({ 'laffa-test-auth.0': value.slice(0, 100), 'laffa-test-auth.1': value.slice(100), 'laffa-web-auth': 'x' })
  }
  /** The settings always answer. The auth server answers this. */
  function authAnswers(answer: () => Promise<Response>) {
    fetchMock.mockImplementation(async (input) =>
      String(input).includes('/auth/') ? answer() : Response.json({ default_locale: 'ar', support_phone: null }),
    )
  }
  const refuse = (error_code: string, status: number) => async () => Response.json({ error_code, msg: 'no' }, { status })
  /** What a proxy or a firewall in front of Supabase answers. */
  const htmlPage = (status: number) => async () => new Response('<html></html>', { status, headers: { 'content-type': 'text/html' } })

  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => vi.useRealTimers())

  it.each([
    ['the token', 3600, refuse('bad_jwt', 403)],
    ['a session that ended', 3600, refuse('session_not_found', 403)],
    ['the refresh', -10, refuse('refresh_token_not_found', 400)],
    ['a banned user', 3600, refuse('user_banned', 403)],
    ['the refresh of a banned user', -10, refuse('user_banned', 400)],
  ])('counts as a guest, and goes, when the server refuses %s', async (_, secondsLeft, answer) => {
    store(secondsLeft)
    authAnswers(answer)
    await expect(readBootstrap(() => config)).resolves.toMatchObject({ profile: null, profileKnown: true })
    expect(server.deleteCookie.mock.calls).toEqual([
      ['laffa-test-auth.0', { path: '/' }],
      ['laffa-test-auth.1', { path: '/' }],
    ])
  })

  it.each([
    ['refresh', 'finds no connection', -10, () => Promise.reject(new TypeError('fetch failed'))],
    ['refresh', 'meets a broken server', -10, async () => new Response('Bad gateway', { status: 502 })],
    ['refresh', 'gets no answer', -10, () => new Promise<Response>(() => {})],
    ['refresh', 'meets the rate limit', -10, refuse('over_request_rate_limit', 429)],
    ['refresh', 'meets a rate limit in HTML', -10, htmlPage(429)],
    ['refresh', 'is blocked by an HTML page', -10, htmlPage(403)],
    ['check', 'finds no connection', 3600, () => Promise.reject(new TypeError('fetch failed'))],
    ['check', 'meets a broken server', 3600, async () => new Response('{}', { status: 500 })],
    ['check', 'meets the rate limit', 3600, refuse('over_request_rate_limit', 429)],
    ['check', 'is blocked by an HTML page', 3600, htmlPage(403)],
  ])('stays when its %s %s', async (_, __, secondsLeft, answer) => {
    vi.useFakeTimers({ now: expires * 1000 })
    store(secondsLeft)
    authAnswers(answer)
    const result = readBootstrap(() => config)
    await vi.advanceTimersByTimeAsync(60_000)
    await expect(result).resolves.toMatchObject({ profile: null, profileKnown: false })
    expect(server.deleteCookie).not.toHaveBeenCalled()
    expect(server.setCookie).not.toHaveBeenCalled()
  })
})
