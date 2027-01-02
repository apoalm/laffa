import { beforeEach, describe, expect, it, vi } from 'vitest'

import source from './worker.js?raw'

const CHROME = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36'
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
// Laffa on the home screen of an iPhone does not say Safari.
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'
const DATA = { title: 'أوردر جديد', body: '252 ج.م', tag: 'order-1', path: '/merchant/orders/1?tab=new', lang: 'ar', dir: 'rtl' }

type Page = { focused: boolean; focus: () => Promise<unknown>; postMessage: (message: unknown, ports?: MessagePort[]) => void }
const listeners = new Map<string, (event: object) => void>()
const shown = vi.fn<(title: string, options: NotificationOptions) => Promise<void>>(async () => {})
const openWindow = vi.fn<(path: string) => Promise<null>>(async () => null)
let pages: Page[]

const page = (focused = false, more: Partial<Page> = {}): Page => ({ focused, focus: vi.fn(async () => {}), postMessage: vi.fn(), ...more })
/** A page that somebody looks at, and whether it tells them already. */
const inFront = (isKnown: unknown) => page(true, { postMessage: vi.fn((_: unknown, ports?: MessagePort[]) => ports?.[0]?.postMessage(isKnown)) })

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
    ['somebody looks at Laffa, which tells them already', CHROME, [inFront(true)], 0], ['somebody looks at Laffa, which does not', CHROME, [inFront(false)], 1],
    ['a page in front that does not answer: it was open before this worker', CHROME, [page(true)], 1], ['a page in front that answers something else', CHROME, [inFront('yes')], 1],
    ['Laffa is in another tab, or minimized', CHROME, [page(false)], 1], ['one of two tabs is looked at', CHROME, [page(false), inFront(true)], 0],
    ['Safari, which takes the permission away if nothing shows', SAFARI, [inFront(true)], 1], ['an iPhone, for the same reason', IPHONE, [inFront(true)], 1],
  ])('%s', async (_, userAgent, open, times) => {
    pages = open
    start(userAgent)
    await push(DATA)
    expect(shown).toHaveBeenCalledTimes(times)
  })

  it('asks the page in front about this very event, and no other page', async () => {
    const [front, other] = [inFront(true), page(false)]
    pages = [front, other]
    start()
    await push(DATA)
    const asked = (one: Page) => vi.mocked(one.postMessage).mock.calls.filter(([message]) => (message as { type: string }).type === 'laffa-known')
    expect(asked(front)).toEqual([[{ type: 'laffa-known', tag: 'order-1' }, [expect.anything()]]])
    expect(asked(other)).toEqual([])
  })

  it.each([['shown', false], ['not shown', true]])('tells every open page that something is new under the bell, also if it is %s', async (_, isKnown) => {
    const [front, other] = [inFront(isKnown), page(false)]
    pages = [front, other]
    start()
    await push(DATA)
    for (const one of [front, other]) expect(one.postMessage).toHaveBeenCalledWith({ type: 'laffa-new' })
    expect(shown).toHaveBeenCalledTimes(isKnown ? 0 : 1)
  })

  it('is shown although a page cannot be told', async () => {
    pages = [page(false, { postMessage: vi.fn(() => { throw new Error('gone') }) })]
    start()
    await push(DATA)
    expect(shown).toHaveBeenCalledOnce()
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
