/** The codes these functions answer with. Apps translate them, like the codes of the database. */
const STATUS_OF_CODE = {
  not_authenticated: 401,
  media_not_allowed: 403,
  media_not_found: 404,
  file_too_large: 413,
  file_type_not_supported: 415,
  too_many_uploads: 429,
  unknown: 500,
} as const

export type ErrorCode = keyof typeof STATUS_OF_CODE

export class CodeError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode) {
    super(code)
    this.name = 'CodeError'
    this.code = code
  }
}

/** Turns the error of an rpc call into one of our codes. */
export function toCodeError(error: { code: string; message: string }): Error {
  // Our database functions raise P0001 with the app code as the message.
  if (error.code === 'P0001' && error.message in STATUS_OF_CODE) {
    return new CodeError(error.message as ErrorCode)
  }
  // A kind that the enum does not have.
  if (error.code === '22P02') return new CodeError('media_not_allowed')
  return new Error(`Database error ${error.code}: ${error.message}`)
}

// Any site may call: a call needs the token of a user, and browsers send no cookies here.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
}

const json = (body: unknown, status: number) =>
  Response.json(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store' } })

/** Reads a body, and stops as soon as it passes the limit. A client may leave the size out, or lie about it. */
export async function readBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get('content-length')) > maxBytes) throw new CodeError('file_too_large')

  const chunks: Uint8Array[] = []
  let size = 0
  const reader = request.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw new CodeError('file_too_large')
    }
    chunks.push(value)
  }

  const body = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.length
  }
  return body
}

/** Runs a POST handler. What it returns becomes the answer, and what it throws becomes a code. */
export async function answer(request: Request, handler: () => Promise<unknown>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: CORS })
  try {
    return json(await handler(), 200)
  } catch (error) {
    if (error instanceof CodeError) return json({ code: error.code }, STATUS_OF_CODE[error.code])
    console.error(error)
    return json({ code: 'unknown' }, 500)
  }
}
