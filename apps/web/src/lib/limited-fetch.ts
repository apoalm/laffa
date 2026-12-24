/** auth-js can retry and wait for longer, but no single request may hold up the visitor. */
const LIMIT_MS = 20_000

const passwordSaves = new Set<AbortController>()

/**
 * The fetch of the browser client. It really stops a request at the limit: a sign-in that ends later
 * would store its session over a newer one.
 */
export const limitedFetch: typeof fetch = (input, init) => {
  const controller = new AbortController()
  const stop = () => controller.abort()
  // Supabase changes a user, and so a password, with PUT. It uses PUT for nothing else we call.
  if (init?.method === 'PUT') passwordSaves.add(controller)
  // Not cleared by the answer, because its body can stall as well. Stopping what has ended does nothing.
  setTimeout(() => {
    stop()
    passwordSaves.delete(controller)
  }, LIMIT_MS)

  // Not AbortSignal.any(), which older phones do not have.
  if (init?.signal?.aborted) stop()
  else init?.signal?.addEventListener('abort', stop, { once: true })
  return fetch(input, { ...init, signal: controller.signal })
}

/** Call it before a sign-out. Supabase stores the session again when a password save ends. */
export function stopPasswordSaves() {
  for (const controller of passwordSaves) controller.abort()
  passwordSaves.clear()
}
