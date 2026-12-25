/** The time limit for Supabase requests from the browser. */
const LIMIT_MS = 20_000
/** For a photo on a slow connection. After it arrives, the function itself waits up to 30 seconds for bunny.net. */
const UPLOAD_LIMIT_MS = 90_000

const passwordSaves = new Set<AbortController>()

/** True for the request with which Supabase renews a session. A sign-in has another grant type. */
const isTokenRefresh = (input: Parameters<typeof fetch>[0]) =>
  typeof input === 'string' && input.includes('grant_type=refresh_token')

const isUpload = (input: Parameters<typeof fetch>[0]) =>
  typeof input === 'string' && input.endsWith('/functions/v1/upload-media')

/**
 * The fetch of the browser client. At the limit it really stops the request: an answer that came later
 * would still make Supabase store its session, over a newer one. It waits for the whole answer, so one
 * that stops halfway fails like a lost connection, whatever its status said.
 */
export const limitedFetch: typeof fetch = async (input, init) => {
  const controller = new AbortController()
  const stop = () => controller.abort()
  const timer = setTimeout(stop, isUpload(input) ? UPLOAD_LIMIT_MS : LIMIT_MS)
  // Not AbortSignal.any(), which older phones do not have.
  if (init?.signal?.aborted) stop()
  else init?.signal?.addEventListener('abort', stop, { once: true })
  // Supabase changes a user, and so a password, with PUT. It uses PUT for nothing else we call.
  if (init?.method === 'PUT') passwordSaves.add(controller)

  try {
    const response = await fetch(input, { ...init, signal: controller.signal })
    const body = await response.arrayBuffer()
    // Stopped while the last of it was being read: Supabase must not see this answer either.
    if (controller.signal.aborted) throw new DOMException('The request was stopped.', 'AbortError')
    const { statusText, headers } = response
    // Supabase ends the session after a 429, and phones on one mobile network share an IP and its limit.
    // It takes a 503 for an outage: it tries again, and keeps the session.
    const status = response.status === 429 && isTokenRefresh(input) ? 503 : response.status
    return new Response(body.byteLength > 0 ? body : null, { status, statusText, headers })
  } finally {
    clearTimeout(timer)
    init?.signal?.removeEventListener('abort', stop)
    passwordSaves.delete(controller)
  }
}

/**
 * Call it when the session goes or changes. Supabase stores the session again when a password save
 * ends, and would bring back the old one.
 */
export function stopPasswordSaves() {
  for (const controller of passwordSaves) controller.abort()
}
