// @vitest-environment jsdom
import { AppError } from '@laffa/shared'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dropPushDevice, setOwner } from './device'
import { ANDROID, fakeBrowser, iphone, KEY, LAPTOP, resetBrowser } from './fake-browser'
import { PushProvider, usePush } from './use-push'

const mocks = vi.hoisted(() => {
  const site = { supabase: () => ({}), pushKey: vi.fn<() => string | undefined>(), isKnown: vi.fn<(tag: string) => boolean>() }
  return {
    save: vi.fn<(client: unknown, userId: string, device: object) => Promise<void>>(),
    /** Who the browser says is signed in, which a tab may not have heard yet. */
    stored: { userId: null as string | null },
    forget: vi.fn<(client: unknown, endpoint: string) => Promise<void>>(),
    site, invalidate: vi.fn<(filters: { predicate(query: object): boolean }) => void>(),
    router: { navigate: vi.fn(), state: { location: { pathname: '/' } }, options: { context: { site, queryClient: null as unknown } } },
    page: { profile: null as { id: string } | null, profileKnown: true },
  }
})
vi.mock('@laffa/api', () => ({ savePushDevice: mocks.save, forgetPushDevice: mocks.forget, NOTIFICATIONS_KEY: ['notifications'] }))
vi.mock('../lib/supabase.browser', () => ({
  getBrowserClient: () => ({ auth: { getSession: async () => ({ data: { session: mocks.stored.userId && { user: { id: mocks.stored.userId } } } }) } }),
}))
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => mocks.router,
  getRouteApi: () => ({ useRouteContext: ({ select }: { select: (context: object) => unknown }) => select({ bootstrap: mocks.page }) }),
}))

const DAY = 24 * 60 * 60 * 1000
const signIn = (id: string | null, profileKnown = true) => {
  mocks.page = { profile: id ? { id } : null, profileKnown }
  mocks.stored.userId = id
}
const aClient = expect.objectContaining({ auth: expect.anything() as unknown }) as unknown
async function open() {
  const hook = renderHook(() => usePush(), { wrapper: PushProvider })
  await act(() => vi.advanceTimersByTimeAsync(0))
  return {
    ...hook, push: () => hook.result.current,
    async change(id: string | null, known?: boolean) {
      signIn(id, known)
      hook.rerender()
      await act(() => vi.advanceTimersByTimeAsync(0))
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  mocks.save.mockReset().mockResolvedValue()
  mocks.forget.mockReset().mockResolvedValue()
  mocks.router.navigate.mockReset()
  mocks.site.pushKey.mockReturnValue(KEY)
  signIn('user-1')
})
afterEach(() => {
  vi.useRealTimers()
  resetBrowser()
})

describe('turning it on', () => {
  it('asks the browser, saves the device, and is on', async () => {
    const browser = fakeBrowser()
    const { push } = await open()
    expect(push().state).toBe('off')
    expect(await act(() => push().turnOn())).toBe('on')
    expect(browser.requestPermission).toHaveBeenCalledOnce()
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith(aClient, 'user-1', { endpoint: browser.subscription!.endpoint, p256dh: 'p256dh', auth: 'auth' })
    expect(push()).toMatchObject({ state: 'on', problem: null })
  })

  it('says what it waits for: first the person, then the connection', async () => {
    const browser = fakeBrowser()
    let answer!: (value: NotificationPermission) => void
    browser.requestPermission.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    mocks.save.mockReturnValue(new Promise(() => {}))
    const { push } = await open()
    await act(async () => void push().turnOn())
    expect(push()).toMatchObject({ state: 'asking', mayAsk: true })
    await act(async () => answer((browser.permission = 'granted')))
    expect(push().state).toBe('saving')
  })

  it.each([['denied', 'blocked'], ['default', 'off']] as const)('takes "%s" for an answer, and that is no failure', async (answer, state) => {
    fakeBrowser({ answer })
    const { push } = await open()
    expect(await act(() => push().turnOn())).toBe(state)
    expect(push()).toMatchObject({ state, problem: null })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('is off again if the device could not be saved, and leaves nothing behind', async () => {
    const browser = fakeBrowser()
    mocks.save.mockRejectedValueOnce(new Error('network'))
    const { push } = await open()
    expect(await act(() => push().turnOn())).toBe('failed')
    expect(push()).toMatchObject({ state: 'off', problem: 'failed' })
    expect(browser.subscription).toBeNull()
    await act(() => push().turnOn())
    expect(push()).toMatchObject({ state: 'on', problem: null })
  })

  it('asks once, however often the button is pressed', async () => {
    const browser = fakeBrowser()
    const { push } = await open()
    await act(async () => void (await Promise.all([push().turnOn(), push().turnOn()])))
    expect(browser.requestPermission).toHaveBeenCalledOnce()
    expect(mocks.save).toHaveBeenCalledOnce()
  })
})

describe('turning it on while something else happens', () => {
  it('says that the browser sent something else than a problem with the connection', async () => {
    fakeBrowser()
    mocks.save.mockRejectedValueOnce(new AppError('push_device_invalid'))
    const { push } = await open()
    expect(await act(() => push().turnOn())).toBe('invalid')
    expect(push()).toMatchObject({ state: 'off', problem: 'invalid' })
  })

  it.each([['worked', true], ['failed', false]])('is nothing to the next account, whether it %s', async (_, works) => {
    const browser = fakeBrowser()
    let settle!: () => void
    mocks.save.mockReturnValueOnce(new Promise((resolve, reject) => (settle = works ? resolve : () => reject(new Error('network')))))
    const { push, change } = await open()
    await act(async () => void push().turnOn())
    await change('user-2')
    await act(async () => settle())
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(push()).toMatchObject({ state: 'off', problem: null })
    expect(browser.subscription).toBeNull()
  })

  it('is not ended by another tab of the same account that opens before it is saved', async () => {
    const browser = fakeBrowser()
    let saved!: () => void
    mocks.save.mockReturnValueOnce(new Promise((resolve) => (saved = resolve)))
    const { push } = await open()
    await act(async () => void push().turnOn())
    // What the other tab does first of all.
    await act(() => dropPushDevice('user-1'))
    await act(async () => saved())
    expect(push().state).toBe('on')
    expect(browser.subscription).not.toBeNull()
  })

  it('goes on asking when the window gets the focus back', async () => {
    const browser = fakeBrowser()
    browser.requestPermission.mockReturnValue(new Promise(() => {}))
    const { push } = await open()
    await act(async () => void push().turnOn())
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(push().state).toBe('asking')
  })
})

describe('turning it off', () => {
  it('stays off if the page had just opened, and was still saving the device', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-1')
    let ready!: (registration: unknown) => void
    const real = await navigator.serviceWorker.ready
    Object.defineProperty(navigator.serviceWorker, 'ready', { configurable: true, value: new Promise((resolve) => (ready = resolve)) })
    const { push } = await open()
    expect(push().state).toBe('on')
    await act(() => push().turnOff())
    await act(async () => ready(real))
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(push().state).toBe('off')
    expect(browser.subscription).toBeNull()
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('ends it here, and tells the database', async () => {
    const browser = fakeBrowser()
    const { push } = await open()
    await act(() => push().turnOn())
    const { endpoint } = browser.subscription!
    await act(() => push().turnOff())
    expect(browser.subscription).toBeNull()
    expect(mocks.forget).toHaveBeenCalledExactlyOnceWith(aClient, endpoint)
    expect(push()).toMatchObject({ state: 'off', problem: null })
    // Somebody who has just turned it off is not asked to turn it on.
    expect(push().mayAsk).toBe(false)
  })

  it('works without a connection: the address is dead, and the next message to it deletes it', async () => {
    fakeBrowser()
    mocks.forget.mockRejectedValue(new Error('network'))
    const { push } = await open()
    await act(() => push().turnOn())
    await act(() => push().turnOff())
    expect(push()).toMatchObject({ state: 'off', problem: null })
  })
})

describe('opening the site', () => {
  it('saves the device again, because the sign-in may be another one', async () => {
    fakeBrowser().subscribed()
    setOwner('user-1')
    const { push } = await open()
    expect(push().state).toBe('on')
    expect(mocks.save).toHaveBeenCalledOnce()
  })

  it('stays on if that fails: it has been saved before', async () => {
    fakeBrowser().subscribed()
    setOwner('user-1')
    mocks.save.mockRejectedValue(new Error('network'))
    expect((await open()).push()).toMatchObject({ state: 'on', problem: null })
  })

  it('drops what the last account left behind, and does not give it to the next one', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-1')
    signIn('user-2')
    const { push } = await open()
    expect(browser.subscription).toBeNull()
    expect(mocks.save).not.toHaveBeenCalled()
    expect(push().state).toBe('off')
  })

  it('drops it for a guest, but not while nobody can say who it is', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-1')
    signIn(null, false)
    const { push, change } = await open()
    expect(browser.subscription).not.toBeNull()
    expect(push().state).toBe('loading')
    await change('user-1')
    expect(push().state).toBe('on')
    await change(null)
    expect(browser.subscription).toBeNull()
  })

  it('leaves those of the next account alone in a tab that hears late of the sign-out before it', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-2')
    signIn(null)
    mocks.stored.userId = 'user-2'
    await open()
    expect(browser.subscription).not.toBeNull()
  })

  it('does not save the device for an account that has gone while the page opened', async () => {
    fakeBrowser().subscribed()
    setOwner('user-1')
    const hook = renderHook(() => usePush(), { wrapper: PushProvider })
    signIn('user-2')
    hook.rerender()
    await act(() => vi.advanceTimersByTimeAsync(10))
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('sees that the person allowed it in the settings, once they are back', async () => {
    const browser = fakeBrowser({ permission: 'denied' })
    const { push } = await open()
    expect(push().state).toBe('blocked')
    browser.permission = 'default'
    await act(async () => void window.dispatchEvent(new Event('focus')))
    expect(push().state).toBe('off')
    browser.permission = 'denied'
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    expect(push().state).toBe('blocked')
  })
})

describe('whether to ask', () => {
  it('waits a week after "not now"', async () => {
    fakeBrowser()
    const first = await open()
    expect(first.push().mayAsk).toBe(true)
    act(() => first.push().later())
    expect(first.push().mayAsk).toBe(false)
    first.unmount()
    vi.setSystemTime(Date.now() + 6 * DAY)
    const second = await open()
    expect(second.push().mayAsk).toBe(false)
    second.unmount()
    vi.setSystemTime(Date.now() + 2 * DAY)
    expect((await open()).push().mayAsk).toBe(true)
  })

  it('asks another account on the same device', async () => {
    fakeBrowser()
    const { push, change } = await open()
    act(() => push().later())
    await change('user-2')
    expect(push().mayAsk).toBe(true)
  })

  it.each([
    ['an iPhone that needs the home screen', { userAgent: iphone('17.5'), standalone: false }, true], ['a browser that refuses', { permission: 'denied' as const }, false],
    ['a browser that cannot', { hasPush: false }, false],
  ])('%s', async (_, browser, expected) => {
    fakeBrowser(browser)
    expect((await open()).push().mayAsk).toBe(expected)
  })

  it('does not ask a guest', async () => {
    fakeBrowser()
    signIn(null)
    expect((await open()).push().mayAsk).toBe(false)
  })
})

it.each([[LAPTOP, true], [ANDROID, false]])('tells a computer from a phone: %s', async (userAgent, expected) => {
  fakeBrowser({ userAgent })
  expect((await open()).push().isComputer).toBe(expected)
})

it('goes where a notification leads, with the router: it asks first if a form has something unsaved', async () => {
  const browser = fakeBrowser()
  const { unmount } = await open()
  act(() => void browser.say({ type: 'laffa-open', path: '/merchant/orders/1?tab=new' }))
  expect(mocks.router.navigate).toHaveBeenCalledExactlyOnceWith({ href: '/merchant/orders/1?tab=new' })
  act(() => void browser.say({ type: 'something-else', path: '/x' }))
  unmount()
  browser.say({ type: 'laffa-open', path: '/x' })
  expect(mocks.router.navigate).toHaveBeenCalledOnce()
})

it('reads the page again if the notification is about what is open: the answer to a complaint would not show', async () => {
  const browser = fakeBrowser()
  mocks.router.options.context.queryClient = { invalidateQueries: mocks.invalidate }
  mocks.router.state.location.pathname = '/orders/1'
  await open()
  act(() => void browser.say({ type: 'laffa-open', path: '/orders/2' }))
  expect(mocks.invalidate).not.toHaveBeenCalled()
  act(() => void browser.say({ type: 'laffa-open', path: '/orders/1' }))
  expect(mocks.router.navigate).toHaveBeenLastCalledWith({ href: '/orders/1' })
  const [[{ predicate }]] = mocks.invalidate.mock.calls as [[{ predicate(query: object): boolean }]]
  expect(['my-orders', 'bootstrap', 'notifications'].map((key) => predicate({ queryKey: [key] }))).toEqual([true, false, false])
})

it.each([true, false])('tells the worker whether whoever looks at the page knows already: %s', async (isKnown) => {
  const browser = fakeBrowser()
  await open()
  mocks.site.isKnown.mockReturnValue(isKnown)
  const { port1, port2 } = new MessageChannel()
  const answer = new Promise((resolve) => (port1.onmessage = ({ data }) => resolve(data)))
  browser.say({ type: 'laffa-known', tag: 'order-1' }, [port2])
  expect(await answer).toBe(isKnown)
  expect(mocks.site.isKnown).toHaveBeenCalledWith('order-1')
  port1.close()
})

it('says nothing without a provider, as in the tests of a page', () => {
  expect(renderHook(() => usePush()).result.current).toMatchObject({ state: 'loading', mayAsk: false })
})
