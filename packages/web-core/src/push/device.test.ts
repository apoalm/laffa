// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dropPushDevice, isComputer, readState, renew, setOwner, subscribe } from './device'
import { ANDROID, fakeBrowser, ipad, iphone, KEY, LAPTOP, resetBrowser } from './fake-browser'

const key = () => KEY
beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
afterEach(() => {
  vi.useRealTimers()
  resetBrowser()
})

describe('what this device can do', () => {
  it.each([
    ['an iPhone in Safari', { userAgent: iphone('17.5'), standalone: false, hasPush: false }, 'homeScreen'],
    ['an iPhone whose Safari has the parts and would refuse', { userAgent: iphone('18.6'), standalone: false }, 'homeScreen'],
    ['an iPhone, from the home screen', { userAgent: iphone('17.5'), standalone: true }, 'off'],
    ['the first iOS that can', { userAgent: iphone('16.4'), standalone: false, hasPush: false }, 'homeScreen'],
    ['the last iOS that cannot', { userAgent: iphone('16.3'), standalone: false, hasPush: false }, 'oldIphone'],
    ['an iPad, which says it is a Mac', { userAgent: ipad('17.5'), touchPoints: 5, standalone: false, hasPush: false }, 'homeScreen'],
    ['an iPad in Chrome, which asks for the page of a computer', { userAgent: `${ipad('11.1')} CriOS/144.0.0.0`, touchPoints: 5, standalone: undefined, hasPush: false }, 'homeScreen'],
    ['an old iPhone, from the home screen', { userAgent: iphone('16.3'), standalone: true, hasPush: false }, 'oldIphone'],
    ['an old iPad', { userAgent: ipad('15.6'), touchPoints: 5, standalone: false, hasPush: false }, 'oldIphone'],
    ['a Mac', { userAgent: ipad('17.5') }, 'off'],
    ['Android', { userAgent: ANDROID }, 'off'],
    ['a browser on Android without push', { userAgent: ANDROID, hasPush: false }, 'unsupported'],
    ['a browser that refuses', { permission: 'denied' as const }, 'blocked'],
  ])('%s', async (_, browser, state) => {
    fakeBrowser(browser)
    expect(await readState(key, 'user-1')).toBe(state)
  })

  it.each([['Android', ANDROID], ['an iPhone, which would go on the home screen for nothing', iphone('17.5')]])('offers nothing if the site has no key: %s', async (_, userAgent) => {
    fakeBrowser({ userAgent, standalone: false })
    expect(await readState(() => undefined, 'user-1')).toBe('unsupported')
  })

  it('says that it cannot, rather than failing, if the settings of the site are wrong', async () => {
    fakeBrowser()
    expect(await readState(() => { throw new Error('invalid env') }, 'user-1')).toBe('unsupported')
  })

  it('is on for the account that turned it on, and for nobody else', async () => {
    fakeBrowser().subscribed()
    setOwner('user-1')
    expect(await readState(key, 'user-1')).toBe('on')
    expect(await readState(key, 'user-2')).toBe('off')
  })

  it.each([[LAPTOP, 0, true], [ipad('17.5'), 0, true], [ipad('17.5'), 5, false], [ANDROID, 5, false], [iphone('17.5'), 5, false]])(
    'knows a computer, which hears nothing once its browser is closed: %s, %s', (userAgent, touchPoints, expected) => {
      fakeBrowser({ userAgent, touchPoints })
      expect(isComputer()).toBe(expected)
    },
  )
})

describe('subscribing', () => {
  it('gives what the database keeps', async () => {
    fakeBrowser({ permission: 'granted' })
    expect(await subscribe(KEY)).toEqual({ endpoint: 'https://fcm.googleapis.com/fcm/send/1', p256dh: 'p256dh', auth: 'auth' })
  })

  it('keeps the address that it has, unless it belongs to an older key of ours', async () => {
    const browser = fakeBrowser().subscribed()
    expect((await subscribe(KEY)).endpoint).toMatch(/1$/)
    expect(browser.unsubscribe).not.toHaveBeenCalled()
    const other = `B${'B'.repeat(85)}A`
    expect((await subscribe(other)).endpoint).toMatch(/2$/)
    expect(browser.unsubscribe).toHaveBeenCalledOnce()
  })

  it('renews the one of an earlier visit, and never makes one: only a press may', async () => {
    const browser = fakeBrowser({ permission: 'granted' })
    expect(await renew(KEY, 'user-1')).toBeUndefined()
    browser.subscribed()
    setOwner('user-2')
    expect(await renew(KEY, 'user-1')).toBeUndefined()
    setOwner('user-1')
    expect(await renew(KEY, 'user-1')).toMatchObject({ p256dh: 'p256dh' })
    // Our key has changed since the last visit.
    const old = browser.subscription!.endpoint
    expect((await renew(`B${'B'.repeat(85)}A`, 'user-1'))!.endpoint).not.toBe(old)
    expect(browser.subscribe).toHaveBeenCalledOnce()
  })

  it('gives up if the browser never answers', async () => {
    const browser = fakeBrowser({ permission: 'granted' })
    browser.subscribe.mockReturnValue(new Promise(() => {}))
    const result = subscribe(KEY).catch(() => 'gave up')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(await result).toBe('gave up')
  })
})

describe('forgetting this device', () => {
  it('ends the subscription in the browser itself, so nothing arrives even if no server hears of it', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-1')
    await dropPushDevice()
    expect(browser.subscription).toBeNull()
  })

  it('leaves the one of the next user: a tab that was asleep hears late that somebody else signed in', async () => {
    const browser = fakeBrowser().subscribed()
    setOwner('user-2')
    await dropPushDevice('user-2')
    expect(browser.unsubscribe).not.toHaveBeenCalled()
    await dropPushDevice('user-1')
    expect(browser.unsubscribe).toHaveBeenCalledOnce()
  })

  it('takes the notifications off the screen: whoever holds the phone next would read them', async () => {
    const browser = fakeBrowser().subscribed()
    const close = vi.fn()
    browser.shown = [{ close }, { close }]
    setOwner('user-1')
    await dropPushDevice('user-1')
    expect(close).not.toHaveBeenCalled()
    await dropPushDevice()
    expect(close).toHaveBeenCalledTimes(2)
    expect(browser.subscription).toBeNull()
  })

  it('asks who is signed in only if there is something to end', async () => {
    const who = vi.fn(async () => 'user-2')
    const browser = fakeBrowser()
    await dropPushDevice(who)
    expect(who).not.toHaveBeenCalled()
    browser.subscribed()
    setOwner('user-2')
    await dropPushDevice(who)
    expect(browser.subscription).not.toBeNull()
    await dropPushDevice(async () => null)
    expect(browser.subscription).toBeNull()
  })

  it('holds nobody up for more than two seconds, and never rejects', async () => {
    const browser = fakeBrowser().subscribed()
    browser.unsubscribe.mockReturnValueOnce(new Promise(() => {}))
    const dropped = vi.fn()
    void dropPushDevice().then(dropped)
    await vi.advanceTimersByTimeAsync(1900)
    expect(dropped).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(dropped).toHaveBeenCalled()
    browser.unsubscribe.mockRejectedValueOnce(new Error('broken'))
    await expect(dropPushDevice()).resolves.toBeUndefined()
  })

  it('does nothing in a browser without any of this', async () => {
    await expect(dropPushDevice()).resolves.toBeUndefined()
  })
})
