import { beforeEach, describe, expect, it, vi } from 'vitest'

import source from './worker.js?raw'

const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36'
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
// Laffa on the home screen of an iPhone does not say Safari.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const DATA = { title: 'أوردر جديد', body: '252 ج.م', tag: 'order-1', path: '/merchant/orders/1?tab=new', lang: 'ar', dir: 'rtl' }

type Page = { focused: boolean; focus: () => Promise<unknown>; postMessage: (message: unknown) => void }
const listeners = new Map<string, (event: object) => void>()
const shown = vi.fn<(title: string, options: NotificationOptions) => Promise<void>>(async () => {})
const openWindow = vi.fn<(path: string) => Promise<null>>(async () => null)
let pages: Page[]

const page = (focused = false, more: Partial<Page> = {}): Page => ({ focused, focus: vi.fn(async () => {}), postMessage: vi.fn(), ...more })

function start(userAgent = CHROME) {
  listeners.clear()
  const scope = {
    addEventListener: (name: string, listener: (event: object) => void) => listeners.set(name, listener),
    skipWaiting: vi.fn(), location: { origin: 'https://partners.laffa.test' }, navigator: { userAgent }, registration: { showNotification: shown },
    clients: { claim: vi.fn(async () => {}), // A page that was open before the worker came is not controlled by it.
      matchAll: vi.fn(async (options?: ClientQueryOptions) => (options?.includeUncontrolled && options.type === 'window' ? pages : [])), openWindow },
  }
  new Function('self', source)(scope)
  return scope
}
/** Runs a listener to its end. */
async function fire(name: string, event: object) {
  let work: Promise<unknown> | undefined
  listeners.get(name)!({ ...event, waitUntil: (promise: Promise<unknown>) => void (work = promise) })
  await work
}
const push = (data: unknown) => fire('push', { data: { json: () => (typeof data === 'string' ? JSON.parse(data) : data) } })
const press = (path: unknown) => {
  const close = vi.fn()
  return fire('notificationclick', { notification: { close, data: { path } } }).then(() => close)
}

beforeEach(() => {
  pages = []
  shown.mockClear()
  openWindow.mockClear()
})

describe('a push', () => {
  it('shows the text as it came, in the place of the last one about the same order', async () => {
    start()
    await push(DATA)
    expect(shown).toHaveBeenCalledWith('أوردر جديد', {
      body: '252 ج.م', tag: 'order-1', renotify: true, lang: 'ar', dir: 'rtl', icon: '/icon-192.png', badge: '/badge-96.png', data: { path: '/merchant/orders/1?tab=new' },
    })
  })

  it.each([
    ['somebody looks at Laffa', CHROME, [page(true)], 0], ['Laffa is in another tab, or minimized', CHROME, [page(false)], 1], ['one of two tabs is looked at', CHROME, [page(false), page(true)], 0],
    ['Safari, which takes the permission away if nothing shows', SAFARI, [page(true)], 1], ['an iPhone, for the same reason', IPHONE, [page(true)], 1],
  ])('%s', async (_, userAgent, open, times) => {
    pages = open
    start(userAgent)
    await push(DATA)
    expect(shown).toHaveBeenCalledTimes(times)
  })

  it.each([['no data', undefined], ['something else', 'not json'], ['a list', '[]'], ['nothing', 'null']])('shows something with %s: a browser would write a text of its own', async (_, data) => {
    start()
    await fire('push', data === undefined ? { data: null } : { data: { json: () => JSON.parse(data) as unknown } })
    expect(shown).toHaveBeenCalledWith('لفه', expect.objectContaining({ data: { path: '/' } }))
  })
})

describe('a press', () => {
  it('comes back to the open tab, which goes to the page itself: a form there may have something unsaved', async () => {
    const open = page()
    pages = [open]
    start()
    const close = await press('/driver/orders?tab=offers')
    expect(close).toHaveBeenCalled()
    expect(open.focus).toHaveBeenCalled()
    expect(open.postMessage).toHaveBeenCalledWith({ type: 'laffa-open', path: '/driver/orders?tab=offers' })
    expect(openWindow).not.toHaveBeenCalled()
  })

  it('opens Laffa if it is closed', async () => {
    start()
    await press('/driver/orders?tab=offers')
    expect(openWindow).toHaveBeenCalledWith('/driver/orders?tab=offers')
  })

  it('opens another tab if the browser does not let the old one come to the front', async () => {
    pages = [page(false, { focus: async () => { throw new Error('not allowed') } })]
    start()
    await press('/orders/1')
    expect(openWindow).toHaveBeenCalledWith('/orders/1')
  })

  it.each(['//evil.test/x', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)', undefined, 7])('never leaves Laffa: %s', async (path) => {
    start()
    await press(path)
    expect(openWindow).toHaveBeenCalledWith('/')
  })
})

it('takes over at once, so that a fix reaches a tab that stays open for days', async () => {
  const scope = start()
  await fire('install', {})
  await fire('activate', {})
  expect(scope.skipWaiting).toHaveBeenCalled()
  expect(scope.clients.claim).toHaveBeenCalled()
})
