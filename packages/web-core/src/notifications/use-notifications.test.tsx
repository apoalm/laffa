// @vitest-environment jsdom
import type { UnreadItem } from '@laffa/api'
import type { SessionProfile } from '@laffa/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { bellPath, NotificationsProvider, useNotifications } from './use-notifications'

const X = '00000000-0000-4000-8000-00000000000a'
const Y = '00000000-0000-4000-8000-00000000000b'
const mocks = vi.hoisted(() => {
  const site = { surface: 'customer', supabase: () => ({}) }
  return {
    site, router: { options: { context: { site } } }, page: { profile: null as object | null }, pathname: '/',
    unread: vi.fn<(userId: string) => Promise<object[]>>(),
    read: vi.fn<(client: unknown, userId: string, what: object) => Promise<void>>(),
  }
})
vi.mock('@laffa/api', () => ({
  NOTIFICATIONS_KEY: ['notifications'],
  unreadNotificationsQuery: (_: unknown, userId: string) => ({
    queryKey: ['notifications', 'unread', userId], queryFn: () => mocks.unread(userId), refetchInterval: 60_000, staleTime: 10_000, retry: false,
  }),
  readNotifications: mocks.read,
}))
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => 'client' }))
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => mocks.router,
  useLocation: ({ select }: { select: (location: object) => unknown }) => select({ pathname: mocks.pathname }),
  getRouteApi: () => ({ useRouteContext: ({ select }: { select: (context: object) => unknown }) => select({ bootstrap: mocks.page }) }),
}))

const person = (id: string, role: SessionProfile['role'], status: SessionProfile['status'] = 'active') => ({ id, role, status, fullName: 'منى', phone: null, locale: null }) as SessionProfile
const line = (id: number, kind: string, subjectId: string | null = X): UnreadItem => ({ id, kind, subjectId })
/** TanStack Query tells the page a moment after it knows, and a page may ask again then. */
async function wait(ms = 0) {
  for (const time of [ms, 5, 5]) await act(() => vi.advanceTimersByTimeAsync(time))
}
let visibility: DocumentVisibilityState
const show = (state: DocumentVisibilityState) => {
  visibility = state
  return act(async () => void document.dispatchEvent(new Event('visibilitychange')))
}
const worker = new EventTarget()
/** The database takes its time to hear what was read. */
const slowly = () => new Promise<void>((resolve) => setTimeout(resolve, 200))
/** What was said to be read, each time. */
const reads = () => mocks.read.mock.calls.map(([, , what]) => what)

async function open() {
  const queryClient = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}><NotificationsProvider>{children}</NotificationsProvider></QueryClientProvider>
  )
  const hook = renderHook(() => useNotifications(), { wrapper })
  await wait()
  return {
    bell: () => hook.result.current,
    async go(pathname: string) {
      mocks.pathname = pathname
      hook.rerender()
      await wait()
    },
    async signIn(profile: SessionProfile | null) {
      mocks.page = { profile }
      hook.rerender()
      await wait()
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  Object.defineProperty(navigator, 'serviceWorker', { value: worker, configurable: true })
  mocks.unread.mockReset().mockResolvedValue([])
  mocks.read.mockReset().mockResolvedValue()
  mocks.page = { profile: person('user-1', 'customer') }
  mocks.pathname = '/'
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('who has a bell', () => {
  it.each([
    ['a guest', 'customer', null, null], ['somebody without a name yet', 'customer', person('1', 'customer', 'incomplete'), null],
    ['a suspended account', 'customer', person('1', 'customer', 'suspended'), null], ['a partner who waits for an answer', 'partners', person('1', 'driver', 'pending'), null],
    ['a partner on the site of customers', 'customer', person('1', 'driver'), null], ['a customer', 'customer', person('1', 'customer'), '/notifications'],
    ['a store', 'partners', person('1', 'merchant'), '/merchant/notifications'], ['a driver', 'partners', person('1', 'driver'), '/driver/notifications'],
    ['a craftsman', 'partners', person('1', 'craftsman'), '/craftsman/notifications'], ['an admin', 'partners', person('1', 'admin'), '/admin/notifications'],
  ] as const)('%s', (_, surface, profile, path) => expect(bellPath(surface, profile)).toBe(path))

  it('asks nothing for a guest', async () => {
    mocks.page = { profile: null }
    const { bell } = await open()
    await wait(120_000)
    expect(mocks.unread).not.toHaveBeenCalled()
    expect(bell()).toMatchObject({ path: null, userId: null, role: null, count: 0 })
  })
})

describe('the number', () => {
  it('is how many are new, and is asked for again every minute', async () => {
    mocks.unread.mockResolvedValue([line(2, 'reward', null), line(1, 'order_accepted')])
    const { bell } = await open()
    expect(bell()).toMatchObject({ path: '/notifications', userId: 'user-1', role: 'customer', count: 2 })
    mocks.unread.mockResolvedValue([line(3, 'reward', null)])
    await wait(60_000)
    expect(bell().count).toBe(1)
  })

  it('is nothing while the answer does not come, and nobody is bothered with that', async () => {
    mocks.unread.mockRejectedValue(new Error('offline'))
    const { bell } = await open()
    expect(bell().count).toBe(0)
  })

  it('comes at once to a page whose device was told', async () => {
    const { bell } = await open()
    mocks.unread.mockResolvedValue([line(1, 'order_accepted')])
    await act(async () => void worker.dispatchEvent(new MessageEvent('message', { data: { type: 'laffa-new' } })))
    await wait()
    expect(bell().count).toBe(1)
  })

  it('never shows one account what the last one had', async () => {
    mocks.unread.mockResolvedValue([line(1, 'order_accepted')])
    const { bell, signIn } = await open()
    expect(bell().count).toBe(1)
    mocks.unread.mockReturnValue(new Promise(() => {}))
    await signIn(null)
    expect(bell()).toMatchObject({ path: null, count: 0, unread: [] })
    await signIn(person('user-2', 'customer'))
    expect(bell()).toMatchObject({ userId: 'user-2', count: 0, unread: [] })
  })
})

describe('what was read', () => {
  it('is gone at once, and the database hears of it', async () => {
    mocks.unread.mockResolvedValue([line(3, 'reward'), line(2, 'reward'), line(1, 'reward')])
    const { bell } = await open()
    await act(() => bell().read({ until: 2 }))
    await wait()
    expect(bell().unread.map(({ id }) => id)).toEqual([3])
    expect(mocks.read).toHaveBeenCalledExactlyOnceWith('client', 'user-1', { until: 2 })
    await act(() => bell().read({ ids: [3] }))
    await wait()
    expect(bell().count).toBe(0)
  })

  it('is new again if the database did not hear of it', async () => {
    mocks.unread.mockResolvedValue([line(1, 'reward')])
    mocks.read.mockRejectedValue(new Error('offline'))
    const { bell } = await open()
    await act(() => bell().read({ until: 1 }))
    await wait()
    expect(bell().count).toBe(1)
  })

  it('does not come back with an answer that was on its way', async () => {
    mocks.unread.mockResolvedValue([line(1, 'reward')])
    const { bell } = await open()
    let late!: (items: object[]) => void
    mocks.unread.mockReturnValueOnce(new Promise((resolve) => (late = resolve))).mockResolvedValue([])
    await act(async () => void worker.dispatchEvent(new MessageEvent('message', { data: { type: 'laffa-new' } })))
    mocks.read.mockImplementation(slowly)
    act(() => void bell().read({ until: 1 }))
    await wait()
    late([line(1, 'reward')])
    await wait()
    expect(bell().count).toBe(0)
    await wait(300)
    expect(bell().count).toBe(0)
  })
})

describe('the page of an order', () => {
  it('still reads all about it for whoever reads something else while it asks', async () => {
    mocks.unread.mockResolvedValue([line(9, 'reward', null)])
    const { go, bell } = await open()
    mocks.unread.mockReturnValueOnce(new Promise(() => {})).mockResolvedValue([line(3, 'complaint_answered')])
    await go(`/orders/${X}`)
    mocks.read.mockImplementation(slowly)
    act(() => void bell().read({ ids: [9] }))
    await wait(300)
    expect(reads()).toEqual([{ ids: [9] }, { ids: [3] }])
  })

  it('tells the database once, also if it does not listen: a database in trouble needs no more questions', async () => {
    mocks.unread.mockResolvedValue([line(3, 'order_on_way')])
    mocks.read.mockRejectedValue(new Error('read only'))
    const { go, bell } = await open()
    await go(`/orders/${X}`)
    for (let i = 0; i < 20; i++) await wait(100)
    expect(reads()).toEqual([{ ids: [3] }])
    expect(bell().count).toBe(1)
    // Whoever comes back tries again.
    await go('/')
    await go(`/orders/${X}`)
    expect(reads()).toHaveLength(2)
  })

  it('reads all about it for whoever comes, the answer to a complaint too, and nothing else', async () => {
    mocks.unread.mockResolvedValue([line(4, 'reward', null), line(3, 'complaint_answered'), line(2, 'order_accepted', Y), line(1, 'order_accepted')])
    const { go, bell } = await open()
    expect(reads()).toEqual([])
    await go(`/orders/${X}`)
    expect(reads()).toEqual([{ ids: [3, 1] }])
    expect(bell().unread.map(({ id }) => id)).toEqual([4, 2])
  })

  it('asks first: what it knew before may be a minute old', async () => {
    const { go } = await open()
    mocks.unread.mockResolvedValue([line(2, 'complaint_answered')])
    await go(`/orders/${X}`)
    expect(reads()).toEqual([{ ids: [2] }])
  })

  it('reads what it shows by itself while somebody stays, and leaves the answer to a complaint new', async () => {
    const { go, bell } = await open()
    await go(`/orders/${X}`)
    mocks.unread.mockResolvedValue([line(6, 'complaint_answered'), line(5, 'order_on_way')])
    await wait(60_000)
    expect(reads()).toEqual([{ ids: [5] }])
    expect(bell().unread.map(({ id }) => id)).toEqual([6])
    // Until they come back to it.
    mocks.unread.mockResolvedValue([line(6, 'complaint_answered')])
    await go('/')
    await go(`/orders/${X}`)
    expect(reads()).toEqual([{ ids: [5] }, { ids: [6] }])
  })

  it('reads nothing while nobody looks at it', async () => {
    const { go } = await open()
    await go(`/orders/${X}`)
    await show('hidden')
    mocks.unread.mockResolvedValue([line(5, 'order_on_way')])
    await act(async () => void worker.dispatchEvent(new MessageEvent('message', { data: { type: 'laffa-new' } })))
    await wait()
    expect(reads()).toEqual([])
    await show('visible')
    await wait()
    expect(reads()).toEqual([{ ids: [5] }])
  })

  it.each([['partners', 'merchant', `/merchant/orders/${X}`, 'order_new'], ['partners', 'admin', `/admin/orders/${X}`, 'stuck_driver'], ['partners', 'craftsman', `/craftsman/requests/${X}`, 'job_given']] as const)(
    'on the site of %s, for a %s',
    async (surface, role, pathname, kind) => {
      mocks.site.surface = surface
      mocks.page = { profile: person('user-3', role) }
      mocks.pathname = pathname
      mocks.unread.mockResolvedValue([line(1, kind)])
      await open()
      expect(reads()).toEqual([{ ids: [1] }])
      mocks.site.surface = 'customer'
    },
  )
})
