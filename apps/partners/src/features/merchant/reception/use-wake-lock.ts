import { useEffect } from 'react'

/** Keeps the screen on, where the browser can. It lets go whenever the page is hidden, so it is asked for again. */
export function useWakeLock(isOn: boolean) {
  useEffect(() => {
    if (!isOn || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let isOver = false
    const hold = async () => {
      if (document.visibilityState !== 'visible') return
      // It refuses with a low battery, for example. Orders are received all the same.
      const next = await navigator.wakeLock.request('screen').catch(() => undefined)
      if (isOver) void next?.release()
      else lock = next
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      isOver = true
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [isOn])
}
