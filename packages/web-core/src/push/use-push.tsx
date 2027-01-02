import { AppError } from '@laffa/shared'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { isAccountUnknown } from '../lib/bootstrap'
import { openNews } from '../lib/open-news'
import { useSite } from '../site'
import { attemptStorage, currentEndpoint, dropPushDevice, isComputer, type PushState, readState, renew, setOwner, subscribe } from './device'

/** "invalid" if the database does not know the address that this browser gave. */
export type PushProblem = 'failed' | 'invalid'

export type Push = {
  state: PushState
  /** Why the last try to turn it on did not work. */
  problem: PushProblem | null
  /** It hears nothing once its browser is closed. */
  isComputer: boolean
  /** Call it from a press: browsers ask nobody otherwise. Never rejects. "off" if the person closed the question. */
  turnOn(): Promise<'on' | 'off' | 'blocked' | PushProblem>
  turnOff(): Promise<void>
  /** False if this account has just said "not now", or nothing here can turn it on. True until the question is answered. */
  mayAsk: boolean
  later(): void
}

// A page without the provider, such as in its own tests, shows nothing about notifications.
const PushContext = createContext<Push>({ state: 'loading', problem: null, isComputer: false, turnOn: async () => 'off', turnOff: async () => {}, mayAsk: false, later() {} })
export const usePush = () => useContext(PushContext)

/** The text for it. */
export const PROBLEMS = { failed: 'push.failed', invalid: 'errors.push_device_invalid' } as const satisfies Record<PushProblem, string>

const LATER_KEY = 'laffa-push-later'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/** When this account said "not now" on this device, if that was less than a week ago. */
function isLater(userId: string): boolean {
  const later = attemptStorage(() => JSON.parse(localStorage.getItem(LATER_KEY) ?? 'null') as { userId?: unknown; at?: unknown } | null)
  return later?.userId === userId && typeof later.at === 'number' && Date.now() - later.at < WEEK_MS
}

/** Supabase is large, and no page waits for it. */
const account = () => import('./account')

const root = getRouteApi('__root__')

/** Knows whether this device gets notifications. Once around the pages of a site. */
export function PushProvider({ children }: { children?: ReactNode }) {
  const site = useSite()
  const router = useRouter()
  const userId = root.useRouteContext({ select: ({ bootstrap }) => bootstrap?.profile?.id ?? null })
  const isUnknown = root.useRouteContext({ select: ({ bootstrap }) => !bootstrap || isAccountUnknown(bootstrap) })
  const [state, setState] = useState<PushState>('loading')
  const [problem, setProblem] = useState<PushProblem | null>(null)
  const [isPostponed, setIsPostponed] = useState(true)
  /** While a button does its work, nothing else says what the state is. */
  const isBusy = useRef(false)
  /** Whose page this is now, for work that began for somebody else. */
  const current = useRef({ userId, look: async () => {} })

  useEffect(() => {
    setProblem(null)
    current.current = { userId, look: async () => {} }
    if (isUnknown) return setState('loading')
    let left = false
    setIsPostponed(!userId || isLater(userId))
    void (async () => {
      // Whatever the last account left here ends before anything is said to this one.
      await dropPushDevice(userId ?? (async () => (await account()).storedUserOf(site)))
      if (!userId) return left || setState('off')
      const now = await readState(site.pushKey, userId)
      if (left) return
      if (!isBusy.current) setState(now)
      // Without an answer it is still saved, from the last time.
      if (now !== 'on') return
      try {
        const device = await renew(site.pushKey()!, userId)
        if (device) await (await account()).saveDevice(site, userId, device)
      } catch {
        // It has been saved before, and the next visit tries again. Only if our key changed in between is this device asked once more.
      }
    })()

    // The person may come back from the settings of the browser.
    const look = async () => {
      if (!userId || document.visibilityState !== 'visible') return
      const now = await readState(site.pushKey, userId)
      if (!left && !isBusy.current) setState(now)
    }
    current.current.look = look
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      left = true
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [site, userId, isUnknown])

  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const listen = ({ data, ports }: MessageEvent<{ type?: unknown; path?: unknown; tag?: unknown } | null>) => {
      if (data?.type === 'laffa-open' && typeof data.path === 'string') openNews(router, data.path)
      if (data?.type === 'laffa-known') ports[0]?.postMessage(site.isKnown(data.tag))
    }
    worker?.addEventListener('message', listen)
    return () => worker?.removeEventListener('message', listen)
  }, [router, site])

  const push = useMemo<Push>(() => {
    /** One button at a time. */
    async function busy<T>(work: (user: string) => Promise<T>): Promise<T | undefined> {
      if (!userId || isBusy.current) return undefined
      isBusy.current = true
      setProblem(null)
      try {
        return await work(userId)
      } finally {
        isBusy.current = false
        // Somebody else came meanwhile, and nothing was said to them yet.
        if (current.current.userId !== userId) void current.current.look()
      }
    }
    function later() {
      if (!userId) return
      attemptStorage(() => localStorage.setItem(LATER_KEY, JSON.stringify({ userId, at: Date.now() })))
      setIsPostponed(true)
    }
    return {
      state, problem, later,
      // The server does not know, and shows nothing of this either.
      isComputer: state !== 'loading' && state !== 'unsupported' && isComputer(),
      mayAsk: ['off', 'homeScreen', 'asking', 'saving'].includes(state) && userId !== null && !isPostponed,
      turnOn: async () =>
        (await busy(async (user) => {
          setState('asking')
          const answer = await Notification.requestPermission().catch(() => 'default' as const)
          if (answer !== 'granted') {
            const next = answer === 'denied' ? 'blocked' : 'off'
            setState(next)
            return next
          }
          setState('saving')
          try {
            // Before it is saved: another tab that opens now would end a subscription without an owner.
            setOwner(user)
            const device = await subscribe(site.pushKey()!)
            await (await account()).saveDevice(site, user, device)
            if (current.current.userId !== user) throw new Error('somebody else')
            setState('on')
            return 'on'
          } catch (error) {
            // Otherwise the next visit would say that it is on.
            await dropPushDevice()
            if (current.current.userId !== user) return 'off'
            const why = error instanceof AppError && error.code === 'push_device_invalid' ? 'invalid' : 'failed'
            setState('off')
            setProblem(why)
            return why
          }
        })) ?? 'off',
      turnOff: () =>
        busy(async () => {
          const endpoint = await currentEndpoint().catch(() => undefined)
          await dropPushDevice()
          setState('off')
          // They have just answered the question.
          later()
          // If it does not arrive, a message to this address finds it dead and deletes it, once it is an hour old.
          if (endpoint) void account().then(({ forgetDevice }) => forgetDevice(site, endpoint)).catch(() => {})
        }),
    }
  }, [site, userId, state, problem, isPostponed])

  return <PushContext value={push}>{children}</PushContext>
}
