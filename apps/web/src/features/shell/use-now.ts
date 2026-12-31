import { getRouteApi } from '@tanstack/react-router'
import { useSyncExternalStore } from 'react'

const MINUTE = 60_000
const root = getRouteApi('__root__')

// One clock for the page, so that every part of it changes in the same moment.
let now = 0
const listeners = new Set<() => void>()

function tick() {
  now = Date.now()
  listeners.forEach((listener) => listener())
}
/** Timers stand still while a phone sleeps. */
const onVisible = () => document.visibilityState === 'visible' && tick()
let timer: ReturnType<typeof setInterval> | undefined

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    timer = setInterval(tick, MINUTE)
    document.addEventListener('visibilitychange', onVisible)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

function read() {
  // Nobody kept it up to date, or the clock of the phone was set back.
  if (Math.abs(Date.now() - now) >= MINUTE) now = Date.now()
  return now
}

/** The time, for whatever depends on it: a store closes and an offer ends while the page is open. */
export function useNow(): number {
  // The browser starts with the time of the server, or its first picture would differ from the page it got.
  const renderedAt = root.useRouteContext({ select: (context) => context.renderedAt })
  return useSyncExternalStore(subscribe, read, () => renderedAt)
}
