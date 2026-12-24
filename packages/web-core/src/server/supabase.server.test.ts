import { AppError } from '@laffa/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createRequestClient, getUserId } from './supabase.server'

const server = vi.hoisted(() => ({
  getCookies: vi.fn<() => Record<string, string>>(),
  setCookie: vi.fn(),
  setResponseHeader: vi.fn(),
}))
vi.mock('@tanstack/react-start/server', () => server)

const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

// Signed with a shared secret, so auth-js asks the server who the user is instead of checking a key.
function createSession(secondsLeft: number) {
  const exp = Math.floor(Date.now() / 1000) + secondsLeft
  return {
    access_token: `${base64({ alg: 'HS256', typ: 'JWT' })}.${base64({ sub: 'user-1', exp })}.c2lnbmF0dXJl`,
    refresh_token: 'refresh-1',
    token_type: 'bearer',
    expires_in: secondsLeft,
    expires_at: exp,
    user: { id: 'user-1' },
  }
}
const signedIn = (secondsLeft: number) => ({
  'laffa-test-auth': `base64-${base64(createSession(secondsLeft))}`,
})

const config = { url: 'http://supabase.test', publishableKey: 'sb_publishable_test', cookieName: 'laffa-test-auth' }
const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const createClient = (signal = new AbortController().signal) => createRequestClient(config, signal)

beforeEach(() => {
  vi.resetAllMocks()
  server.getCookies.mockReturnValue({})
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('getUserId', () => {
  it('is null for a guest, without a request', async () => {
    await expect(getUserId(createClient())).resolves.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns the id of a token the server accepts', async () => {
    server.getCookies.mockReturnValue(signedIn(3600))
    fetchMock.mockResolvedValue(json({ id: 'user-1' }))
    await expect(getUserId(createClient())).resolves.toBe('user-1')
  })

  it('rejects with our own error for a token the server refuses', async () => {
    server.getCookies.mockReturnValue(signedIn(3600))
    fetchMock.mockResolvedValue(json({ error_code: 'bad_jwt', msg: 'no' }, 403))
    const failure = getUserId(createClient())
    await expect(failure).rejects.toBeInstanceOf(AppError)
    await expect(failure).rejects.toMatchObject({ code: 'not_authenticated' })
  })
})

describe('createRequestClient', () => {
  it('sends a refreshed session back, with headers that keep it out of shared caches', async () => {
    server.getCookies.mockReturnValue(signedIn(-10))
    fetchMock.mockImplementation((input) =>
      Promise.resolve(String(input).includes('/token') ? json(createSession(3600)) : json({ id: 'user-1' })),
    )
    await expect(getUserId(createClient())).resolves.toBe('user-1')
    expect(server.setCookie).toHaveBeenCalledWith(
      'laffa-test-auth',
      expect.stringMatching(/^base64-/),
      expect.objectContaining({ path: '/', sameSite: 'lax' }),
    )
    expect(server.setResponseHeader).toHaveBeenCalledWith('Cache-Control', expect.stringContaining('no-store'))
  })

  it('removes the old parts of a session that needs fewer of them now', async () => {
    const [[name, value]] = Object.entries(signedIn(-10)) as [[string, string]]
    server.getCookies.mockReturnValue({ [`${name}.0`]: value.slice(0, 100), [`${name}.1`]: value.slice(100) })
    fetchMock.mockImplementation((input) =>
      Promise.resolve(String(input).includes('/token') ? json(createSession(3600)) : json({ id: 'user-1' })),
    )
    await expect(getUserId(createClient())).resolves.toBe('user-1')
    expect(server.setCookie.mock.calls).toEqual([
      [`${name}.0`, '', expect.objectContaining({ maxAge: 0 })],
      [`${name}.1`, '', expect.objectContaining({ maxAge: 0 })],
      [name, expect.stringMatching(/^base64-/), expect.objectContaining({ path: '/' })],
    ])
  })

  it('cancels its requests with the signal, and starts no other', async () => {
    vi.useFakeTimers()
    server.getCookies.mockReturnValue(signedIn(-10))
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    )
    const controller = new AbortController()
    const settled = vi.fn()
    void getUserId(createClient(controller.signal)).then(settled, settled)
    await vi.advanceTimersByTimeAsync(100)
    expect(fetchMock).toHaveBeenCalledOnce()

    controller.abort()
    expect(fetchMock.mock.lastCall?.[1]?.signal?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledOnce()
    // A failed refresh would clear the session, so an abandoned one must not count as failed.
    expect(server.setCookie).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
