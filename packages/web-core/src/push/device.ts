import type { PushDevice } from '@laffa/api'

// What this browser does about notifications. Browser only, and without the account or the page.

export type PushState =
  /** Nobody has looked yet. The server always says this. */
  | 'loading'
  | 'on'
  | 'off'
  /** The browser is asking the person. */
  | 'asking'
  /** They said yes, and the device is being saved. */
  | 'saving'
  /** The person, or the browser by itself, refused. Only its settings can undo that. */
  | 'blocked'
  /** An iPhone allows them only for a site on the home screen. */
  | 'homeScreen'
  | 'oldIphone'
  | 'unsupported'

/** Who turned it on here. Not a secret: it tells the subscription of this account from the one of the last. */
const OWNER_KEY = 'laffa-push-owner'
const DROP_MS = 2000
const SUBSCRIBE_MS = 20_000

/** Storage can be blocked. Then nobody is known to have turned it on. */
export function attemptStorage<T>(use: () => T): T | undefined {
  try {
    return use()
  } catch {
    return undefined
  }
}
export const setOwner = (userId: string) => void attemptStorage(() => localStorage.setItem(OWNER_KEY, userId))
const ownerOf = () => attemptStorage(() => localStorage.getItem(OWNER_KEY))

/** Rejects if `work` takes longer than `ms`. */
function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('late')), ms)))
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
/** A computer hears nothing once its browser is closed. A phone does. */
export const isComputer = () => !isApple() && !/Android|Mobile/.test(navigator.userAgent)

/** True before iOS 16.4. A browser that asks for the page of a computer gives a version that means nothing. */
function isOldApple(): boolean {
  const ua = navigator.userAgent
  const [, major, minor] = /OS (\d+)_(\d+)/.exec(ua) ?? (/CriOS|FxiOS|EdgiOS/.test(ua) ? null : /Version\/(\d+)\.(\d+)/.exec(ua)) ?? []
  return Number(major) + Number(minor) / 100 < 16.04
}

/** Why this device cannot have notifications, if it cannot. */
function lack(key: () => string | undefined): 'homeScreen' | 'oldIphone' | 'unsupported' | undefined {
  if (!key()) return 'unsupported'
  if (isApple()) {
    if (isOldApple()) return 'oldIphone'
    if ((navigator as { standalone?: boolean }).standalone !== true) return 'homeScreen'
  }
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? undefined : 'unsupported'
}

const registration = () => navigator.serviceWorker.getRegistration()
const subscription = async () => (await (await registration())?.pushManager.getSubscription()) ?? null

/** What is true now for this account. Never rejects. */
export async function readState(key: () => string | undefined, userId: string): Promise<Exclude<PushState, 'loading' | 'asking' | 'saving'>> {
  try {
    const lacking = lack(key)
    if (lacking) return lacking
    if (Notification.permission === 'denied') return 'blocked'
    const current = Notification.permission === 'granted' ? await subscription().catch(() => null) : null
    return current && ownerOf() === userId ? 'on' : 'off'
  } catch {
    // Notifications are an extra: whatever is wrong with them, the page goes on without.
    return 'unsupported'
  }
}

/** The same bytes as the key, in the letters that it is written with. */
const lettersOf = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/** The address of this browser. Asks for one if there is none, unless `mayAsk` says no by then. */
async function addressOf(key: string, mayAsk: () => boolean): Promise<PushDevice | undefined> {
  const work = async () => {
    await navigator.serviceWorker.register('/sw.js')
    const { pushManager } = await navigator.serviceWorker.ready
    let current = await pushManager.getSubscription()
    const keyOfIt = current?.options.applicationServerKey
    const isOld = keyOfIt && lettersOf(keyOfIt) !== key
    if (!mayAsk() || (current && isOld && !(await current.unsubscribe()))) return undefined
    // Our key has changed since, and a browser takes one at a time.
    if (isOld) current = null
    if (!current && !mayAsk()) return undefined
    current ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    const { endpoint, keys } = current.toJSON()
    return { endpoint: endpoint!, p256dh: keys!.p256dh!, auth: keys!.auth! }
  }
  return within(work(), SUBSCRIBE_MS)
}

/** For somebody who pressed the button. The permission has to be there. */
export async function subscribe(key: string): Promise<PushDevice> {
  const device = await addressOf(key, () => true)
  if (!device) throw new Error('no address')
  return device
}

/** The address from an earlier visit of this account. Undefined if it was turned off, perhaps a moment ago. */
export async function renew(key: string, userId: string): Promise<PushDevice | undefined> {
  return (await subscription()) ? addressOf(key, () => ownerOf() === userId) : undefined
}

/** The address of this browser, if it has one. */
export const currentEndpoint = async () => (await subscription())?.endpoint

/**
 * Nothing arrives on this device any more, unless `keepFor` is the one who turned it on. It is called only if
 * there is something to end. It works without a connection, never rejects, and holds nobody up for long.
 */
export async function dropPushDevice(keepFor?: string | (() => Promise<string | null>)): Promise<void> {
  const drop = async () => {
    const worker = await registration()
    const current = await worker?.pushManager.getSubscription()
    if (!worker || !current) return
    const user = typeof keepFor === 'function' ? await keepFor() : keepFor
    if (user && ownerOf() === user) return
    attemptStorage(() => localStorage.removeItem(OWNER_KEY))
    await current.unsubscribe()
    // Those that are on the screen are theirs too.
    for (const shown of await worker.getNotifications()) shown.close()
  }
  if ('serviceWorker' in navigator) await within(drop(), DROP_MS).catch(() => {})
}
