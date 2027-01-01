// @vitest-environment jsdom
import { createClient } from '@supabase/supabase-js'
import type { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { limitedFetch } from '../lib/limited-fetch'
import { createQueryClient } from '../lib/query-client'
import { setOwner } from '../push/device'
import { fakeBrowser, resetBrowser } from '../push/fake-browser'
import { createSessionActions, followSession, signOutThisDevice } from './session'

// The real Supabase client on a fake network: what it stores, and when, is what matters here.

const client = vi.hoisted(() => ({ current: undefined as unknown }))
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => client.current }))

const site = { supabase: () => ({ url: '', publishableKey: '', cookieName: '' }), getBootstrap: vi.fn() }

type Request = { path: string; answer(body: object, status?: number): void; stallBody(status: number): void; aborted: boolean }
let requests: Request[]
let stored: Map<string, string>
let queryClient: QueryClient
let actions: ReturnType<typeof createSessionActions>
let stop: () => void

const token = (id: string) => {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: id, exp: 4_000_000_000 })}.c2lnbmF0dXJl`
}
const session = (id: string) => ({
  access_token: token(id),
  refresh_token: `refresh-${id}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: 4_000_000_000,
  user: { id },
})
const storedUser = () => {
  const value = stored.get('auth')
  return value ? (JSON.parse(value) as { user: { id: string } }).user.id : null
}
async function requestTo(path: string, count = 1) {
  await vi.waitFor(() => expect(requests.filter((request) => request.path.includes(path))).toHaveLength(count))
  return requests.filter((request) => request.path.includes(path))[count - 1]!
}
async function signInAs(id: string, count = 1) {
  const done = actions.signIn({ phone: '+201012345678', password: 'secret123' })
  ;(await requestTo('/token', count)).answer(session(id))
  await done
}

/** Tabs share the storage and hear about each other, as in a browser. */
const newTab = () =>
  createClient('https://project.supabase.co', 'key', {
    global: { fetch: limitedFetch },
    auth: {
      storageKey: 'auth',
      autoRefreshToken: false,
      storage: {
        getItem: (key) => stored.get(key) ?? null,
        setItem: (key, value) => void stored.set(key, value),
        removeItem: (key) => void stored.delete(key),
      },
    },
  })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  requests = []
  stored = new Map()
  vi.stubGlobal('fetch', (input: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const request: Request = {
        path: String(input),
        answer: (body, status = 200) => resolve(Response.json(body, { status })),
        // The status arrives, and then nothing more.
        stallBody(status) {
          const body = new ReadableStream({
            start: (stream) => init.signal?.addEventListener('abort', () => stream.error(new DOMException('', 'AbortError'))),
          })
          resolve(new Response(body, { status }))
        },
        aborted: false,
      }
      requests.push(request)
      init.signal?.addEventListener('abort', () => {
        request.aborted = true
        reject(new DOMException('aborted', 'AbortError'))
      })
    }),
  )
  client.current = newTab()
  queryClient = createQueryClient(site)
  actions = createSessionActions(queryClient, site)
  stop = followSession({ invalidate: vi.fn(), state: { location: { pathname: '/login', search: {} } }, getMatchedRoutes: () => [[], {}, undefined] } as never, queryClient, site)
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  resetBrowser()
})

describe('with the real Supabase client', () => {
  it('announces a stored session as a sign-in first, and then as the initial session', async () => {
    stored.set('auth', JSON.stringify(session('user-1')))
    const heard: unknown[] = []
    newTab().auth.onAuthStateChange((event, current) => void heard.push([event, current?.user.id]))
    await vi.waitFor(() => expect(heard).toHaveLength(2))
    expect(heard).toEqual([['SIGNED_IN', 'user-1'], ['INITIAL_SESSION', 'user-1']])
  })

  it('stops a password save when the visitor signs out, so it cannot bring the session back', async () => {
    await signInAs('user-1')
    const saving = actions.setPassword({ userId: 'user-1', password: 'secret123' }).catch((error: unknown) => error)
    const save = await requestTo('/user')
    const leaving = signOutThisDevice(queryClient, site)
    save.answer({ id: 'user-1' })
    await leaving
    await saving
    expect(save.aborted).toBe(true)
    expect(storedUser()).toBeNull()

    await signInAs('user-2', 2)
    expect(storedUser()).toBe('user-2')
  })

  it('is signed out before the server answers', async () => {
    await signInAs('user-1')
    await signOutThisDevice(queryClient, site)
    expect(storedUser()).toBeNull()
    const revoke = await requestTo('/logout')

    // The next one signs in meanwhile, and the late answer is not about them.
    await signInAs('user-2', 2)
    revoke.answer({})
    await vi.advanceTimersByTimeAsync(50)
    expect(storedUser()).toBe('user-2')
  })

  it('stops the notifications of this device on the way out, also without a connection', async () => {
    await signInAs('user-1')
    const browser = fakeBrowser().subscribed()
    setOwner('user-1')
    await signOutThisDevice(queryClient, site)
    expect(storedUser()).toBeNull()
    expect(browser.subscription).toBeNull()
  })

  it('is signed out even if the browser does not let go of the notifications', async () => {
    await signInAs('user-1')
    fakeBrowser().subscribed().unsubscribe.mockReturnValue(new Promise(() => {}))
    const leaving = signOutThisDevice(queryClient, site)
    await vi.advanceTimersByTimeAsync(2100)
    await leaving
    expect(storedUser()).toBeNull()
  })

  it('gives up a sign-in after 20 seconds, so it cannot replace a newer session', async () => {
    const stalled = actions.signIn({ phone: '+201012345678', password: 'secret123' }).catch((error: unknown) => error)
    const request = await requestTo('/token')
    await vi.advanceTimersByTimeAsync(20_500)
    expect(await stalled).toMatchObject({ code: 'network' })
    await signInAs('user-2', 2)
    request.answer(session('user-1'))
    await vi.advanceTimersByTimeAsync(50)
    expect(storedUser()).toBe('user-2')
  })

  it.each([['user-1', null], ['user-2', 'still theirs']])('ends the notifications that %s turned on, once user-2 signs in in another tab', async (owner, left) => {
    await signInAs('user-1')
    const browser = fakeBrowser().subscribed()
    setOwner(owner)
    const other = newTab().auth.signInWithPassword({ phone: '+201112345678', password: 'secret123' })
    ;(await requestTo('/token', 2)).answer(session('user-2'))
    await other
    await vi.advanceTimersByTimeAsync(50)
    expect(browser.subscription && 'still theirs').toBe(left)
  })

  it('leaves the notifications of the next account alone when it hears late that the last one left', async () => {
    await signInAs('user-1')
    const browser = fakeBrowser().subscribed()
    setOwner('user-2')
    // What a tab that was asleep meets: the sign-out is the first news, and the next account is there already.
    stored.set('auth', JSON.stringify(session('user-2')))
    const news = new BroadcastChannel('auth')
    news.postMessage({ event: 'SIGNED_OUT', session: null })
    await vi.advanceTimersByTimeAsync(50)
    news.close()
    expect(browser.subscription).not.toBeNull()
  })

  it('waits for the browser to let go, so that the next one to sign in does not get the old address', async () => {
    await signInAs('user-1')
    const browser = fakeBrowser().subscribed()
    let letGo!: (done: boolean) => void
    browser.unsubscribe.mockReturnValue(new Promise((resolve) => (letGo = resolve)))
    const left = vi.fn()
    const leaving = signOutThisDevice(queryClient, site).then(left)
    await vi.advanceTimersByTimeAsync(200)
    expect(left).not.toHaveBeenCalled()
    letGo(true)
    await leaving
    expect(left).toHaveBeenCalled()
  })

  it('stops a password save when somebody else signs in in another tab, and starts none after', async () => {
    await signInAs('user-1')
    const saving = actions.setPassword({ userId: 'user-1', password: 'secret123' }).catch((error: unknown) => error)
    const save = await requestTo('/user')
    const other = newTab().auth.signInWithPassword({ phone: '+201112345678', password: 'secret123' })
    ;(await requestTo('/token', 2)).answer(session('user-2'))
    await other
    await vi.waitFor(() => expect(save.aborted).toBe(true))
    save.answer({ id: 'user-1' })
    expect(await saving).toMatchObject({ code: 'network' })
    expect(storedUser()).toBe('user-2')

    const sent = requests.length
    const registration = { userId: 'user-1', fullName: 'Sara', role: 'customer', locale: 'ar' } as const
    await expect(actions.setPassword({ userId: 'user-1', password: 'secret123' })).rejects.toMatchObject({ code: 'not_authenticated' })
    await expect(actions.completeRegistration(registration)).rejects.toMatchObject({ code: 'not_authenticated' })
    expect(requests.length).toBe(sent)
  })

  it('keeps the session when its refresh meets the rate limit, and tries again', async () => {
    await signInAs('user-1')
    stored.set('auth', JSON.stringify({ ...session('user-1'), expires_at: 1 }))
    const saving = actions.setPassword({ userId: 'user-1', password: 'secret123' })
    const tooMany = { error_code: 'over_request_rate_limit', msg: 'no' }
    ;(await requestTo('refresh_token')).answer(tooMany, 429)
    const second = await requestTo('refresh_token', 2)
    expect(storedUser()).toBe('user-1')
    second.answer(session('user-1'))
    ;(await requestTo('/user')).answer({ id: 'user-1' })
    await saving
    expect(storedUser()).toBe('user-1')
  })

  it('still says "too many tries" for a sign-in and a code', async () => {
    const tooMany = { error_code: 'over_request_rate_limit', msg: 'no' }
    const signIn = actions.signIn({ phone: '+201012345678', password: 'secret123' }).catch((error: unknown) => error)
    ;(await requestTo('/token')).answer(tooMany, 429)
    expect(await signIn).toMatchObject({ code: 'too_many_requests' })
    const code = actions.sendCode('+201012345678', { createUser: true }).catch((error: unknown) => error)
    ;(await requestTo('/otp')).answer(tooMany, 429)
    expect(await code).toMatchObject({ code: 'too_many_requests' })
    expect(requests).toHaveLength(2)
  })

  const phone = '+201012345678'
  const userId = 'user-1'
  it.each([
    ['checkPhone', () => actions.checkPhone(phone)],
    ['sendCode', () => actions.sendCode(phone, { createUser: true })],
    ['verifyCode', () => actions.verifyCode({ phone, code: '123456', sentAt: Date.now() })],
    ['signIn', () => actions.signIn({ phone, password: 'secret123' })],
    ['setPassword', () => actions.setPassword({ userId, password: 'secret123' })],
    ['completeRegistration', () => actions.completeRegistration({ userId, fullName: 'Sara', role: 'customer', locale: 'ar' })],
  ])('%s: an answer cut off by the limit is a network error, whatever its status', async (_, call) => {
    await signInAs(userId)
    for (const stall of [undefined, 200, 400]) {
      const count = requests.length
      const done = call().then(() => 'worked', (error: unknown) => error)
      await vi.waitFor(() => expect(requests.length).toBe(count + 1))
      if (stall) requests[count]!.stallBody(stall)
      await vi.advanceTimersByTimeAsync(20_500)
      expect(await done).toMatchObject({ code: 'network' })
    }
  })
})
