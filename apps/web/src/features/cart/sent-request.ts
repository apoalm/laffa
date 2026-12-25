// An order leaves a note on the device before it is sent. The note goes with the answer, so one that is still
// there means that nobody knows: the connection broke, or the phone closed the page.

const KEY = 'laffa-sent'

export function rememberSent(userId: string, requestId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, requestId }))
  } catch {
    // Storage can be blocked. The number of the cart itself still stops a second order.
  }
}

export function forgetSent() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // As above.
  }
}

export function lastSent(userId: string): string | null {
  try {
    const sent = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { userId?: unknown; requestId?: unknown } | null
    return sent?.userId === userId && typeof sent.requestId === 'string' ? sent.requestId : null
  } catch {
    return null
  }
}
