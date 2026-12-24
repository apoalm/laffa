import type { AuthActions } from '@laffa/api'

// A device has one session, and Supabase saves it whenever a call that uses it ends. Two calls at once
// could undo each other, so every call that touches the session waits here for the one before it. No
// call waits forever: each app limits how long a request may take.
// Browser only: the state belongs to the page, not to one screen.

let lastTurn: Promise<unknown> = Promise.resolve()
/** Aborts when the session is closed. Each session has its own. */
let closing = new AbortController()

function inTurn<T>(call: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(call)
  lastTurn = turn.catch(() => {})
  return turn
}

async function signOut(actions: AuthActions) {
  try {
    await actions.signOut()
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
  return inTurn(async () => {
    if (!isShown()) return false
    await call()
    if (isShown()) return true
    await signOut(actions)
    return false
  })
}

/**
 * Makes calls that need the session, in order. Returns false if the session was closed meanwhile. No
 * call starts once the screen is gone.
 */
export async function callsInSession(isShown: () => boolean, ...calls: (() => Promise<void>)[]): Promise<boolean> {
  const { signal } = closing
  const closed = new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }))
  for (const call of calls) {
    const started = await inTurn(async () => {
      if (signal.aborted || !isShown()) return false
      await Promise.race([call(), closed])
      return true
    })
    if (!started) return false
  }
  return !signal.aborted
}
