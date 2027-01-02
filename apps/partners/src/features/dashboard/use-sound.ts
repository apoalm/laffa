import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { type Alarm, createAlarm } from './alarm-sound'
import { addSound } from './sound-on'
import { useWakeLock } from './use-wake-lock'

export type Sound = {
  /** It can be heard. False until somebody pressed a button, and again when the browser took the sound away. */
  isOn: boolean
  /** Call it from a press. False if the browser does not allow it. */
  start(): Promise<boolean>
  stop(): void
  /** Repeats until it is hushed. */
  ring(): void
  hush(): void
  /** Once. */
  chime(): void
}

/** The sound of a page that receives orders. The screen stays on while it is on. */
export function useSound(): Sound {
  const [isOn, setIsOn] = useState(false)
  /** The same for a chime, which may come before the page is drawn again. */
  const isWanted = useRef(false)
  const alarm = useRef<Alarm | null>(null)
  const change = useCallback((next: boolean) => {
    isWanted.current = next
    setIsOn(next)
  }, [])

  // A phone that was locked, or that took a call, may have lost the sound. The page must not say then that it
  // receives orders. While it is hidden nobody reads it, and it asks again when it comes back.
  const check = useCallback(async () => {
    if (!isWanted.current || document.visibilityState !== 'visible' || !alarm.current || alarm.current.isAwake()) return
    const isAwake = await alarm.current.wake()
    if (!isAwake) change(false)
  }, [change])
  useEffect(() => {
    if (!isOn) return
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [isOn, check])

  useWakeLock(isOn)
  useEffect(() => (isOn ? addSound() : undefined), [isOn])

  useEffect(
    () => () => {
      alarm.current?.close()
      alarm.current = null
    },
    [],
  )

  return useMemo<Sound>(
    () => ({
      isOn,
      async start() {
        alarm.current ??= createAlarm({ onChange: () => void check() })
        const isAwake = await alarm.current.wake()
        change(isAwake)
        return isAwake
      },
      stop() {
        alarm.current?.hush()
        change(false)
      },
      ring: () => alarm.current?.ring(),
      hush: () => alarm.current?.hush(),
      chime() {
        if (isWanted.current) alarm.current?.chime()
      },
    }),
    [isOn, check, change],
  )
}
