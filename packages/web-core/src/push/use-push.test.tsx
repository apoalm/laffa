// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setOwner } from './device'
import { ANDROID, fakeBrowser, iphone, KEY, LAPTOP, resetBrowser } from './fake-browser'
import { PushProvider, usePush } from './use-push'

const mocks = vi.hoisted(() => {
  const site = { supabase: () => ({}), pushKey: vi.fn<() => string | undefined>() }
  return {
    save: vi.fn<(client: unknown, userId: string, device: object) => Promise<void>>(),
    forget: vi.fn<(client: unknown, endpoint: string) => Promise<void>>(),
    site, router: { navigate: vi.fn(), options: { context: { site } } },
    page: { profile: null as { id: string } | null, profileKnown: true },
  }
})
vi.mock('@laffa/api', () => ({ savePushDevice: mocks.save, forgetPushDevice: mocks.forget }))
vi.mock('../lib/supabase.browser', () => ({ getBrowserClient: () => ({}) }))
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => mocks.router,
  getRouteApi: () => ({ useRouteContext: ({ select }: { select: (context: object) => unknown }) => select({ bootstrap: mocks.page }) }),
}))

const DAY = 24 * 60 * 60 * 1000
const signIn = (id: string | null, profileKnown = true) => (mocks.page = { profile: id ? { id } : null, profileKnown })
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
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith({}, 'user-1', { endpoint: browser.subscription!.endpoint, p256dh: 'p256dh', auth: 'auth' })
    expect(push()).toMatchObject({ state: 'on', hasFailed: false })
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
    expect(push()).toMatchObject({ state, hasFailed: false })
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('is off again if the device could not be saved, and leaves nothing behind', async () => {
    const browser = fakeBrowser()
    mocks.save.mockRejectedValueOnce(new Error('network'))
    const { push } = await open()
    expect(await act(() => push().turnOn())).toBe('failed')
    expect(push()).toMatchObject({ state: 'off', hasFailed: true })
    expect(browser.subscription).toBeNull()
    await act(() => push().turnOn())
    expect(push()).toMatchObject({ state: 'on', hasFailed: false })
  })

  it('asks once, however often the button is pressed', async () => {
    const browser = fakeBrowser()
    const { push } = await open()
    await act(async () => void (await Promise.all([push().turnOn(), push().turnOn()])))
    expect(browser.requestPermission).toHaveBeenCalledOnce()
    expect(mocks.save).toHaveBeenCalledOnce()
  })
})

describe('turning it off', () => {
  it('ends it here, and tells the database', async () => {
    const browser = fakeBrowser()
    const { push } = await open()
    await act(() => push().turnOn())
    const { endpoint } = browser.subscription!
    await act(() => push().turnOff())
    expect(browser.subscription).toBeNull()
    expect(mocks.forget).toHaveBeenCalledExactlyOnceWith({}, endpoint)
    expect(push()).toMatchObject({ state: 'off', hasFailed: false })
    // Somebody who has just turned it off is not asked to turn it on.
    expect(push().mayAsk).toBe(false)
  })

  it('works without a connection: the address is dead, and the next message to it deletes it', async () => {
    fakeBrowser()
    mocks.forget.mockRejectedValue(new Error('network'))
    const { push } = await open()
    await act(() => push().turnOn())
    await act(() => push().turnOff())
    expect(push()).toMatchObject({ state: 'off', hasFailed: false })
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
    expect((await open()).push()).toMatchObject({ state: 'on', hasFailed: false })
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

it('says nothing without a provider, as in the tests of a page', () => {
  expect(renderHook(() => usePush()).result.current).toMatchObject({ state: 'loading', mayAsk: false })
})
