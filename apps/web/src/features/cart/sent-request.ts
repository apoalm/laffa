import { cartActions, currentCart } from './cart-store'

// An order leaves a note on the device before it is sent. The note goes with the answer, so one that is still
// there means that nobody knows: the connection broke, or the phone closed the page.

const KEY = 'laffa-sent'

type Sent = { requestId: string; storeId: string; /** By the clock of this device. */ at: number }

export function rememberSent(userId: string, { requestId, storeId }: Pick<Sent, 'requestId' | 'storeId'>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, requestId, storeId, at: Date.now() }))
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

export function lastSent(userId: string): Sent | null {
  try {
    const sent = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Partial<Record<keyof Sent, unknown>> & { userId?: unknown }) | null
    if (sent?.userId !== userId || typeof sent.requestId !== 'string') return null
    return { requestId: sent.requestId, storeId: String(sent.storeId), at: Number(sent.at) }
  } catch {
    return null
  }
}

/** The customer sees the order now, so nobody is in doubt any more, and its cart is not waiting to be ordered. */
export function settleSent(userId: string, orders: readonly { requestId: string | null }[]) {
  const sent = lastSent(userId)
  if (!sent || !orders.some(({ requestId }) => requestId === sent.requestId)) return
  forgetSent()
  const cart = currentCart()
  if (cart?.requestId === sent.requestId) cartActions.takeOut(cart)
}
