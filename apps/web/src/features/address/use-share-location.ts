import { useEffect, useRef, useState } from 'react'

export type Coordinates = { latitude: number; longitude: number }

const WAIT_MS = 10_000

/** Asks where the customer is, only when they press. Nothing depends on the answer. */
export function useShareLocation(onFound: (location: Coordinates) => void) {
  const [state, setState] = useState<'idle' | 'sharing' | 'denied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  function finish(next: 'idle' | 'denied' | 'failed') {
    clearTimeout(timer.current)
    setState(next)
  }

  function share() {
    // Missing on a page without https.
    if (!navigator.geolocation) return finish('failed')
    setState('sharing')
    clearTimeout(timer.current)
    // The browser counts only from the moment it was allowed, and its question may stay open for ever.
    timer.current = setTimeout(() => setState('failed'), WAIT_MS)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        finish('idle')
        // Also when it comes late.
        onFound({ latitude: coords.latitude, longitude: coords.longitude })
      },
      (error) => finish(error.code === error.PERMISSION_DENIED ? 'denied' : 'failed'),
      { enableHighAccuracy: true, timeout: WAIT_MS, maximumAge: 60_000 },
    )
  }

  return { state, share }
}
