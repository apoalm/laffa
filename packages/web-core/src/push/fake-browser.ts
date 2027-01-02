import { vi } from 'vitest'

// What a browser has for notifications, for tests: jsdom has none of it.

export const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36'
export const LAPTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36'
export const iphone = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version.replace('.', '_')} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`
/** An iPad says that it is a Mac. */
export const ipad = (version: string) =>
  `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Safari/605.1.15`

export const KEY = `B${'A'.repeat(86)}`
const bytesOf = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0)).buffer

const own = (target: object, name: string, value: unknown) => Object.defineProperty(target, name, { configurable: true, value })

type Options = {
  userAgent?: string
  /** Opened from the home screen. Only an iPhone and an iPad say it. */
  standalone?: boolean
  touchPoints?: number
  permission?: NotificationPermission
  /** What the person presses when the browser asks. */
  answer?: NotificationPermission
  hasPush?: boolean
}

export function fakeBrowser({ userAgent = ANDROID, standalone, touchPoints = 0, permission = 'default', answer = 'granted', hasPush = true }: Options = {}) {
  let count = 0
  const worker = new EventTarget()
  const browser = {
    permission, answer,
    subscription: null as ReturnType<typeof subscriptionFor> | null,
    unsubscribe: vi.fn<() => Promise<boolean>>(async () => {
      browser.subscription = null
      return true
    }),
    subscribe: vi.fn(async ({ applicationServerKey }: { applicationServerKey: string }) => {
      if (browser.permission !== 'granted') throw new DOMException('', 'NotAllowedError')
      return (browser.subscription ??= subscriptionFor(applicationServerKey))
    }),
    requestPermission: vi.fn(async () => (browser.permission = browser.permission === 'default' ? browser.answer : browser.permission)),
    register: vi.fn(async () => registration),
    /** What the worker says when somebody presses a notification. */
    say: (data: unknown, ports: MessagePort[] = []) => worker.dispatchEvent(new MessageEvent('message', { data, ports })),
    /** The notifications on the screen of the device. */
    shown: [] as { close: () => void }[],
    /** A subscription from an earlier visit. */
    subscribed(key = KEY) {
      browser.permission = 'granted'
      browser.subscription = subscriptionFor(key)
      return browser
    },
  }
  const subscriptionFor = (key: string) => {
    const endpoint = `https://fcm.googleapis.com/fcm/send/${++count}`
    return {
      endpoint, options: { applicationServerKey: bytesOf(key) },
      toJSON: () => ({ endpoint, keys: { p256dh: 'p256dh', auth: 'auth' } }), unsubscribe: () => browser.unsubscribe(),
    }
  }
  const registration = { getNotifications: async () => browser.shown, pushManager: { getSubscription: async () => browser.subscription, subscribe: browser.subscribe } }
  Object.assign(worker, {
    register: browser.register, ready: Promise.resolve(registration),
    getRegistration: async () => (browser.subscription || browser.register.mock.calls.length > 0 ? registration : undefined),
  })
  for (const [name, value] of Object.entries({ userAgent, standalone, maxTouchPoints: touchPoints, serviceWorker: worker })) own(navigator, name, value)
  if (hasPush) {
    own(window, 'PushManager', class {})
    own(window, 'Notification', { get permission() { return browser.permission }, requestPermission: browser.requestPermission })
  }
  return browser
}

/** Call it after each test. */
export function resetBrowser() {
  for (const name of ['userAgent', 'standalone', 'maxTouchPoints', 'serviceWorker']) Reflect.deleteProperty(navigator, name)
  for (const name of ['PushManager', 'Notification']) Reflect.deleteProperty(window, name)
  localStorage.clear()
}
