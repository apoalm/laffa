import { AppError, type AppErrorCode } from '@laffa/shared'
import { useEffect, useRef, useState } from 'react'

const codeOf = (error: unknown): AppErrorCode => (error instanceof AppError ? error.code : 'unknown')

/**
 * Runs the requests of one screen, one at a time: a press while another is running does nothing.
 * An error goes to its own handler, if it has one. Otherwise it becomes `error`.
 *
 * A task that returns "leaving" has moved the visitor on. The app may need a moment to show the next
 * screen, so this one stays busy: a second press must not send a second message.
 */
export function useTask<Name extends string>() {
  const [running, setRunning] = useState<Name | null>(null)
  const [error, setError] = useState<AppErrorCode | null>(null)
  // State changes too late to stop a second press that comes at once.
  const busy = useRef(false)

  async function run(
    name: Name,
    task: () => Promise<void | 'leaving'>,
    handlers: Partial<Record<AppErrorCode, () => void>> = {},
  ) {
    if (busy.current) return
    busy.current = true
    setRunning(name)
    setError(null)
    let leaving = false
    try {
      leaving = (await task()) === 'leaving'
    } catch (cause) {
      const code = codeOf(cause)
      const handle = handlers[code]
      if (handle) handle()
      else setError(code)
    } finally {
      if (!leaving) {
        busy.current = false
        setRunning(null)
      }
    }
  }

  return { running, error, run }
}

/** False once the screen is gone, so that a late answer does not move the visitor. */
export function useIsShown() {
  const shown = useRef(false)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
    }
  }, [])
  return () => shown.current
}
