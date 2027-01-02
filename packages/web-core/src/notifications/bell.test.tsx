// @vitest-environment jsdom
import type { BellItem } from '@laffa/api'
import { AppError, createI18n, type Locale, type SessionProfile } from '@laffa/shared'
import { DirectionProvider } from '@laffa/ui/components/direction'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NotificationBell } from './bell'
import { NotificationList } from './notification-list'
import { NotificationsProvider } from './use-notifications'

/** What the database would do. */
const db = vi.hoisted(() => ({ lines: [] as { id: number; owner: string; isNew: boolean; kind: string; subjectId: string | null; details: object; at: string }[], isDown: false, hold: null as Promise<void> | null, reads: [] as object[] }))
const mocks = vi.hoisted(() => {
  const site = { surface: 'partners', supabase: () => ({}) }
  return { router: { navigate: vi.fn(), state: { location: { pathname: '/merchant/orders' } }, options: { context: { site, queryClient: null as unknown } } }, page: { profile: null as object | null, locale: 'en' } }
})
vi.mock('@laffa/api', () => {
  const key = ['notifications']
  const linesOf = async (owner: string) => {
    if (db.isDown) throw new AppError('network')
    await db.hold
    return db.lines.filter((line) => line.owner === owner).toSorted((a, b) => b.id - a.id)
  }
  return {
    NOTIFICATIONS_KEY: key, UNREAD_LIMIT: 100,
    unreadNotificationsQuery: (_: unknown, owner: string) => ({
      queryKey: [...key, 'unread', owner], queryFn: async () => (await linesOf(owner)).filter(({ isNew }) => isNew).slice(0, 100), retry: false,
    }),
    notificationsQuery: (_: unknown, owner: string) => ({
      queryKey: [...key, 'list', owner], retry: false, initialPageParam: null,
      queryFn: async ({ pageParam }: { pageParam: number | null }) => (await linesOf(owner)).filter(({ id }) => pageParam === null || id < pageParam).slice(0, 30).map((line) => ({ ...line })),
      getNextPageParam: (last: BellItem[]) => (last.length < 30 ? null : last.at(-1)!.id),
    }),
    readNotifications: async (_: unknown, owner: string, what: { until: number }) => {
      if (db.isDown) throw new AppError('network')
      db.reads.push(what)
      for (const line of db.lines) if (line.owner === owner && line.id <= what.until) line.isNew = false
    },
  }
})
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => 'client' }))
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => mocks.router, useLocation: () => null,
  getRouteApi: () => ({ useRouteContext: ({ select }: { select: (context: object) => unknown }) => select({ bootstrap: mocks.page }) }),
  Link: ({ to, children, ...rest }: { to: string; children: ReactNode }) => <a href={to} {...rest}>{children}</a>,
}))

const merchant = (id: string) => ({ id, role: 'merchant', status: 'active', fullName: 'منى', phone: null, locale: null }) as SessionProfile
const happen = (id: number, kind = 'order_new', more: object = {}) =>
  db.lines.push({ id, owner: 'user-1', isNew: true, kind, subjectId: `order-${id}`, details: { number: 1000 + id, price_cents: 25200 }, at: new Date().toISOString(), ...more })

const width = { isWide: true, listeners: new Set<() => void>() }
const resize = (isWide: boolean) => act(() => { width.isWide = isWide; width.listeners.forEach((listener) => listener()) })

async function show(children: ReactNode = <NotificationBell place="beside" />, locale: Locale = 'en') {
  mocks.page.locale = locale
  const queryClient = new QueryClient()
  mocks.router.options.context.queryClient = queryClient
  const page = () => (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={createI18n(locale, { ar: {}, en: {} })}>
        <DirectionProvider dir={locale === 'ar' ? 'rtl' : 'ltr'}><NotificationsProvider>{children}</NotificationsProvider></DirectionProvider>
      </I18nextProvider>
    </QueryClientProvider>
  )
  const { rerender } = render(page())
  await act(async () => {})
  return {
    /** What the page does when its device is told. */
    hear: () => act(() => queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })),
    queryClient,
    async signIn(profile: SessionProfile | null) {
      mocks.page = { ...mocks.page, profile }
      rerender(page())
      await act(async () => {})
    },
  }
}
const bell = () => screen.getByRole('button', { name: /^Notifications/ })
const press = (button: HTMLElement) => act(async () => void fireEvent.click(button))
const panel = () => screen.queryByRole('dialog', { name: 'Notifications' })
const lines = () => within(screen.getByRole('list')).getAllByRole('button').map((line) => line.textContent!.replace(/[\u2066\u2069]/g, ''))
/** The numbers of the lines that are marked as new. */
const fresh = () => lines().filter((text) => text.startsWith('New: ')).map((text) => Number(/#1(\d+)/.exec(text)![1]))

beforeEach(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
  Object.assign(width, { isWide: true })
  window.matchMedia = (() => ({
    get matches() { return width.isWide },
    addEventListener: (_: string, listener: () => void) => width.listeners.add(listener), removeEventListener: (_: string, listener: () => void) => width.listeners.delete(listener),
  })) as never
  Object.assign(db, { lines: [], isDown: false, hold: null, reads: [] })
  mocks.router.state.location.pathname = '/merchant/orders'
  mocks.page = { profile: merchant('user-1'), locale: 'en' }
  mocks.router.navigate.mockReset()
})
afterEach(cleanup)

describe('the bell', () => {
  it.each([[0, 'الإشعارات', ''], [2, 'الإشعارات، 2 جديد', '2'], [99, 'الإشعارات، 99 جديد', '99'], [120, 'الإشعارات، 99+ جديد', '99+']])('with %i new', async (count, name, shown) => {
    for (let id = 1; id <= count; id++) happen(id)
    await show(undefined, 'ar')
    expect((await screen.findByRole('button', { name })).textContent).toBe(shown)
  })

  it('stands there without a number until the answer comes, and if none comes', async () => {
    db.isDown = true
    happen(1)
    await show()
    expect(bell().textContent).toBe('')
  })

  it('is not there for a guest', async () => {
    mocks.page = { profile: null, locale: 'en' }
    await show()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('leads to a page on a phone, and opens a list on a laptop', async () => {
    width.isWide = false
    happen(1)
    await show()
    expect((await screen.findByRole('link', { name: 'Notifications, 1 new' })).getAttribute('href')).toBe('/merchant/notifications')
    resize(true)
    expect(screen.queryByRole('link')).toBeNull()
    await press(bell())
    expect(panel()).not.toBeNull()
  })

  it('closes its list when the window gets narrow, and does not open it again by itself', async () => {
    await show()
    await press(bell())
    resize(false)
    expect(panel()).toBeNull()
    resize(true)
    expect(panel()).toBeNull()
  })

  it('closes with Escape, and has the focus again', async () => {
    await show()
    bell().focus()
    await press(bell())
    await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }))
    await waitFor(() => expect(panel()).toBeNull())
    expect(document.activeElement).toBe(bell())
  })
})

describe('the list', () => {
  it('shows the newest first with the words of the notification, and what was new stays marked while it is open', async () => {
    happen(1, 'topup_approved', { isNew: false, details: { price_cents: 20000 } })
    happen(2, 'order_called_off')
    happen(3)
    await show()
    await press(bell())
    expect(lines()).toEqual([
      expect.stringMatching(/^New: New order #1003.*EGP.252\. Open it and answer\.$/), expect.stringMatching(/^New: Laffa cancelled order #1002/), expect.stringMatching(/^Your money was added/),
    ])
    expect(db.reads).toEqual([{ until: 3 }])
    expect(bell().textContent).toBe('')
    expect(fresh()).toEqual([3, 2])
  })

  it('has nothing new when it is opened again', async () => {
    happen(1)
    await show()
    await press(bell())
    expect(fresh()).toEqual([1])
    await press(bell())
    expect(panel()).toBeNull()
    await press(bell())
    expect(lines()).toHaveLength(1)
    expect(fresh()).toEqual([])
  })

  it('takes in what comes while it is open', async () => {
    happen(1)
    const { hear } = await show()
    await press(bell())
    happen(2)
    await hear()
    await waitFor(() => expect(fresh()).toEqual([2, 1]))
    await waitFor(() => expect(db.reads).toEqual([{ until: 1 }, { until: 2 }]))
    await waitFor(() => expect(bell().textContent).toBe(''))
  })

  it('says that it did not load, and then nothing counts as read', async () => {
    happen(1)
    await show()
    await waitFor(() => expect(bell().textContent).toBe('1'))
    db.isDown = true
    await press(bell())
    expect(await screen.findByText('Check your connection and try again.', { exact: false })).toBeTruthy()
    expect(bell().textContent).toBe('1')
    expect(db.reads).toEqual([])
    db.isDown = false
    await press(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(fresh()).toEqual([1]))
  })

  it('shows what it knew with "try again" above it, and goes on by itself once there is a connection', async () => {
    happen(1)
    const { hear } = await show()
    await press(bell())
    await press(bell())
    expect(panel()).toBeNull()
    happen(2)
    await hear()
    await waitFor(() => expect(bell().textContent).toBe('1'))
    db.isDown = true
    await press(bell())
    // It stays there, whatever else is asked and told meanwhile.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(lines()).toHaveLength(1)
    // The number is asked for again every minute, and brings the list with it.
    await hear()
    db.isDown = false
    await hear()
    await waitFor(() => expect(fresh()).toEqual([2]))
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('begins with what was read the last time, while it asks', async () => {
    happen(1)
    await show()
    await press(bell())
    await waitFor(() => expect(db.reads).toEqual([{ until: 1 }]))
    await press(bell())
    let answer!: () => void
    db.hold = new Promise((resolve) => (answer = resolve))
    await press(bell())
    expect(lines()).toHaveLength(1)
    expect(fresh()).toEqual([])
    expect(db.reads).toHaveLength(1)
    await act(async () => answer())
  })

  it('says that it asks when it knows of something newer', async () => {
    happen(1)
    const { hear } = await show()
    await press(bell())
    await waitFor(() => expect(db.reads).toHaveLength(1))
    await press(bell())
    happen(2)
    await hear()
    let answer!: () => void
    db.hold = new Promise((resolve) => (answer = resolve))
    await press(bell())
    expect(screen.getByRole('status', { name: 'Loading' })).toBeTruthy()
    await act(async () => answer())
    await waitFor(() => expect(fresh()).toEqual([2]))
    expect(screen.queryByRole('status', { name: 'Loading' })).toBeNull()
  })

  it('says so when nothing has happened yet', async () => {
    await show()
    await press(bell())
    expect(screen.getByText('No notifications yet')).toBeTruthy()
    expect(screen.getByText('When something happens, you’ll find it here.')).toBeTruthy()
    expect(db.reads).toEqual([])
  })

  it('clears a number that counts older ones than it shows', async () => {
    for (let id = 1; id <= 40; id++) happen(id, 'order_new', { isNew: id <= 5 })
    await show()
    await waitFor(() => expect(bell().textContent).toBe('5'))
    await press(bell())
    await waitFor(() => expect(bell().textContent).toBe(''))
  })

  it('goes on with older ones, and none of them twice although something came in between', async () => {
    for (let id = 1; id <= 40; id++) happen(id)
    const { hear } = await show()
    await press(bell())
    expect(lines()).toHaveLength(30)
    happen(41)
    await hear()
    await press(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(lines()).toHaveLength(41))
    expect(new Set(lines()).size).toBe(41)
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })

  it('opens the page of a line, and closes', async () => {
    happen(7)
    await show()
    await press(bell())
    await press(within(screen.getByRole('list')).getByRole('button'))
    expect(mocks.router.navigate).toHaveBeenCalledExactlyOnceWith({ href: '/merchant/orders/order-7?tab=new' })
    await waitFor(() => expect(panel()).toBeNull())
  })

  it('reads the page again if it is open already: the answer to a complaint would not show', async () => {
    happen(7, 'complaint_answered')
    mocks.router.state.location.pathname = '/merchant/orders/order-7'
    const { queryClient } = await show()
    const again = vi.spyOn(queryClient, 'invalidateQueries')
    await press(bell())
    again.mockClear()
    await press(within(screen.getByRole('list')).getByRole('button'))
    const asked = again.mock.calls.map(([filters]) => filters?.predicate).find(Boolean)!
    const isAsked = (key: string) => asked({ queryKey: [key] } as never)
    expect(['my-orders', 'complaints', 'bootstrap', 'notifications'].map(isAsked)).toEqual([true, true, false, false])
  })

  it('reads nothing again for a page that is not open yet', async () => {
    happen(7)
    const { queryClient } = await show()
    const again = vi.spyOn(queryClient, 'invalidateQueries')
    await press(bell())
    await press(within(screen.getByRole('list')).getByRole('button'))
    expect(again.mock.calls.some(([filters]) => filters?.predicate)).toBe(false)
  })

  it('starts anew for whoever takes the place of the last one', async () => {
    happen(5)
    db.lines.push({ id: 3, owner: 'user-2', isNew: true, kind: 'order_new', subjectId: 'x', details: { number: 1003 }, at: new Date().toISOString() })
    const { signIn } = await show(<NotificationList />)
    await waitFor(() => expect(db.reads).toEqual([{ until: 5 }]))
    await signIn(merchant('user-2'))
    await waitFor(() => expect(db.reads).toEqual([{ until: 5 }, { until: 3 }]))
    expect(fresh()).toEqual([3])
  })

  it('never shows one account what the last one had', async () => {
    happen(1)
    const { signIn } = await show(<NotificationList />)
    await waitFor(() => expect(lines()).toHaveLength(1))
    await signIn(null)
    expect(screen.queryByRole('list')).toBeNull()
    await signIn(merchant('user-2'))
    expect(screen.queryByRole('list')).toBeNull()
    expect(await screen.findByText('No notifications yet')).toBeTruthy()
  })
})
