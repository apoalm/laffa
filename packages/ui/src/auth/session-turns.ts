import type { AuthActions } from '@laffa/api'
import { AppError } from '@laffa/shared'

// A device has one session, and Supabase saves it whenever a call that uses it ends. Two calls at once
// could undo each other, and an answer can come after the visitor has moved on. So every call that
// touches the session waits here for the one before it, and the rules for late answers live here.
// Browser only: the state belongs to the page, not to one screen.

/** A call that takes longer ends as a network error, so that the next one can start. */
const CALL_LIMIT_MS = 20_000

let lastTurn: Promise<unknown> = Promise.resolve()
/** True while the session belongs to a sign-in that was in time. */
let isOpen = false
/** Aborts when the session is closed. Each session has its own. */
let closing = new AbortController()

function inTurn<T>(call: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(call)
  lastTurn = turn.catch(() => {})
  return turn
}

/** Waits for a call up to the limit. `onLate` runs if the call works after that. */
function inTime(call: Promise<void>, onLate?: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    let isLate = false
    const timer = setTimeout(() => {
      isLate = true
      reject(new AppError('network'))
    }, CALL_LIMIT_MS)
    call.then(
      () => {
        clearTimeout(timer)
        if (isLate) onLate?.()
        else resolve()
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

async function signOut(actions: AuthActions) {
  isOpen = false
  try {
    await inTime(actions.signOut())
  } catch {
    // The device is signed out even so.
  }
}

/** Signs out this device. A running save is not waited for, and what comes after it is dropped. */
export function closeSession(actions: AuthActions): Promise<void> {
  closing.abort()
  closing = new AbortController()
  return inTurn(() => signOut(actions))
}

/**
 * Makes a call that signs in. Returns false if the visitor left before it ended: the session is then
 * closed again, before any other call can start, so a newer one is never touched.
 */
export function openSession(call: () => Promise<void>, actions: AuthActions, isShown: () => boolean): Promise<boolean> {
  // Nobody waits for this answer any more, but it still signed in. A newer session is left alone.
  const undo = () => void inTurn(async () => (isOpen ? undefined : signOut(actions)))

  return inTurn(async () => {
    if (!isShown()) return false
    isOpen = false
    await inTime(call(), undo)
    if (isShown()) return (isOpen = true)
    await signOut(actions)
    return false
  })
}

/**
 * Makes calls that need the session, in order. Returns false if the session was closed meanwhile. No
 * call starts once the screen is gone: the session may be somebody else's by then.
 */
export async function callsInSession(isShown: () => boolean, ...calls: (() => Promise<void>)[]): Promise<boolean> {
  const { signal } = closing
  const closed = new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))
  for (const call of calls) {
    const started = await inTurn(async () => {
      if (signal.aborted || !isShown()) return false
      await Promise.race([inTime(call()), closed])
      return true
    })
    if (!started) return false
  }
  return !signal.aborted
}
