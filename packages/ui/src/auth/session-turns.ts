import type { AuthActions } from '@laffa/api'

// A device has one session, and Supabase saves it whenever a call that uses it ends. Two calls at once
// could undo each other, and an answer can come after the visitor has moved on. So every call that
// touches the session waits here for the one before it, and the rules for late answers live here.
// Browser only: the state belongs to the page, not to one screen.

let lastTurn: Promise<unknown> = Promise.resolve()
let timesClosed = 0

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

/** Signs out this device, after the running call. What `callsInSession` still has to do is dropped. */
export function closeSession(actions: AuthActions): Promise<void> {
  timesClosed += 1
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

/** Makes calls that need the session, in order. Returns false if the session was closed meanwhile. */
export async function callsInSession(...calls: (() => Promise<void>)[]): Promise<boolean> {
  const started = timesClosed
  const isOpen = () => timesClosed === started
  for (const call of calls) {
    await inTurn(async () => {
      if (isOpen()) await call()
    })
  }
  return isOpen()
}
