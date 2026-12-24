// @vitest-environment jsdom
import { createClient } from '@supabase/supabase-js'
import type { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { limitedFetch } from '../../lib/limited-fetch'
import { createQueryClient } from '../../lib/query-client'
import { createSessionActions, followSession, signOutThisDevice } from './session'

// The real Supabase client on a fake network: what it stores, and when, is what matters here.

const client = vi.hoisted(() => ({ current: undefined as unknown }))
vi.mock('../../lib/supabase.browser', () => ({ getBrowserClient: () => client.current }))
vi.mock('../../lib/bootstrap.functions', () => ({ getBootstrap: vi.fn() }))

type Request = { path: string; method: string; answer(body: object): void; aborted: boolean }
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

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  requests = []
  stored = new Map()
  vi.stubGlobal('fetch', (input: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const request: Request = {
        path: String(input),
        method: init.method ?? 'GET',
        answer: (body) => resolve(Response.json(body)),
        aborted: false,
      }
      requests.push(request)
      init.signal?.addEventListener('abort', () => {
        request.aborted = true
        reject(new DOMException('aborted', 'AbortError'))
      })
    }),
  )
  client.current = createClient('https://project.supabase.co', 'key', {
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
  queryClient = createQueryClient()
  actions = createSessionActions(queryClient)
  stop = followSession({ invalidate: vi.fn(), state: { location: { pathname: '/login', search: {} } } } as never, queryClient)
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('with the real Supabase client', () => {
  it('stops a password save when the visitor signs out, so it cannot bring the session back', async () => {
    await signInAs('user-1')
    const saving = actions.setPassword('secret123').catch((error: unknown) => error)
    const save = await requestTo('/user')
    const leaving = signOutThisDevice(queryClient)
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
    await signOutThisDevice(queryClient)
    expect(storedUser()).toBeNull()
    const revoke = await requestTo('/logout')

    // The next one signs in meanwhile, and the late answer is not about them.
    await signInAs('user-2', 2)
    revoke.answer({})
    await vi.advanceTimersByTimeAsync(50)
    expect(storedUser()).toBe('user-2')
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
})
