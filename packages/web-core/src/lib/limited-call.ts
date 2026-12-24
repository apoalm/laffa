/**
 * The time limit for a call from the browser to our own server. The server waits up to 5 seconds for
 * Supabase, and the rest is for a slow connection.
 */
const LIMIT_MS = 12_000

/** Gives `run` a signal that aborts at the limit, or with the signal of the caller. */
export async function limitedCall<T>(run: (signal: AbortSignal) => Promise<T>, caller?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const stop = () => controller.abort()
  const timer = setTimeout(stop, LIMIT_MS)
  // Not AbortSignal.any(), which older phones do not have.
  if (caller?.aborted) stop()
  else caller?.addEventListener('abort', stop, { once: true })
  try {
    return await run(controller.signal)
  } finally {
    clearTimeout(timer)
    caller?.removeEventListener('abort', stop)
  }
}
