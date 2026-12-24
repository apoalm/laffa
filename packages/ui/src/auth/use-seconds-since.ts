import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, 250)
  // A tab in the background may get no timers, so it catches up as soon as it is seen again.
  document.addEventListener('visibilitychange', onChange)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onChange)
  }
}

const never = () => Infinity

/** Whole seconds since a moment, read from the clock each time. Infinity if there is no moment. */
export function useSecondsSince(moment: number | null): number {
  return useSyncExternalStore(
    subscribe,
    () => (moment === null ? Infinity : Math.max(0, Math.floor((Date.now() - moment) / 1000))),
    never,
  )
}
