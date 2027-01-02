import { answer, CodeError } from '../_shared/http.ts'
import { isSame } from '../_shared/secret.ts'
import { encryptPush, toBase64Url, type VapidKeys, vapidHeader } from '../_shared/web-push.ts'
import { type PushDetails, render } from './render.ts'
import { pathOf, tagOf } from './routes.ts'

/** A row of take_push_messages: one message for one device. */
export type PushRow = {
  device_id: string
  endpoint: string
  p256dh: string
  auth: string
  locale: 'ar' | 'en'
  role: string
  kind: string
  subject_id: string | null
  details: PushDetails
  seconds_left: number
}

export type PushDeps = {
  /** Only the database knows it. */
  secret: string
  keys: VapidKeys
  /** What waits now. The database gives each message once, so whatever is not sent from here is lost. */
  take: () => Promise<PushRow[]>
  /** The devices that gave up their address. */
  forget: (deviceIds: string[]) => Promise<void>
  fetcher: typeof fetch
  now: () => number
  wait: (ms: number) => Promise<void>
}

const MAX_ROUNDS = 10
const AT_ONCE = 20
const TIMEOUT_MS = 5000
const PAUSE_MS = 2000
/** Half of what a token lasts. Apple refuses a server that signs a new one for each message. */
const TOKEN_MS = 6 * 60 * 60 * 1000
/** Nobody has to be woken for these. */
const CAN_WAIT = /^(reward|topup_|subscription_|complaint_|account_)/

type Outcome = 'sent' | 'gone' | 'failed'

const tokens = new Map<string, { header: Promise<string>; until: number }>()
/** One token for each service, kept as long as this instance of the function lives. */
function tokenFor(endpoint: string, keys: VapidKeys, now: number): Promise<string> {
  const { origin } = new URL(endpoint)
  const known = tokens.get(origin)
  if (known && now < known.until) return known.header
  const header = vapidHeader(endpoint, keys, now)
  tokens.set(origin, { header, until: now + TOKEN_MS })
  // A key that does not work is not remembered as an answer.
  header.catch(() => tokens.delete(origin))
  return header
}

export function handlePush(request: Request, deps: PushDeps): Promise<Response> {
  return answer(request, async () => {
    if (!(await isSame(request.headers.get('x-push-secret') ?? '', deps.secret))) throw new CodeError('not_authenticated')

    const count: Record<Outcome, number> = { sent: 0, gone: 0, failed: 0 }
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const rows = await deps.take()
      if (rows.length === 0) break
      const gone: string[] = []
      const queue = [...rows]
      await Promise.all(
        Array.from({ length: Math.min(AT_ONCE, rows.length) }, async () => {
          for (let row = queue.shift(); row; row = queue.shift()) {
            const outcome = await send(row, deps)
            count[outcome] += 1
            if (outcome === 'gone') gone.push(row.device_id)
          }
        }),
      )
      if (gone.length > 0) await deps.forget(gone)
    }
    return count
  })
}

async function send(row: PushRow, { keys, fetcher, now, wait }: PushDeps): Promise<Outcome> {
  // Whoever has the address and the keys of a device can write to it, and an error may repeat them. So the log gets neither.
  const fail = (reason: string): Outcome => {
    console.error(`A notification was not sent: ${row.kind}, device ${row.device_id}: ${reason}`)
    return 'failed'
  }
  let request: RequestInit
  try {
    const tag = tagOf(row)
    const text = { ...render(row, now()), tag, path: pathOf(row), lang: row.locale, dir: row.locale === 'ar' ? 'rtl' : 'ltr' }
    const topic = toBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tag)))).slice(0, 32)
    request = {
      method: 'POST',
      headers: {
        Authorization: await tokenFor(row.endpoint, keys, now()),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(row.seconds_left),
        Topic: topic,
        Urgency: CAN_WAIT.test(row.kind) ? 'normal' : 'high',
      },
      body: await encryptPush(row, JSON.stringify(text)),
      redirect: 'error',
    }
  } catch {
    return fail('it could not be written')
  }

  for (let attempt = 1; ; attempt += 1) {
    let status: number
    try {
      status = (await fetcher(row.endpoint, { ...request, signal: AbortSignal.timeout(TIMEOUT_MS) })).status
    } catch (error) {
      // It may have arrived all the same, and a second one is worse than none.
      return fail(error instanceof Error ? `no answer (${error.name})` : 'no answer')
    }
    if (status >= 200 && status < 300) return 'sent'
    if (status === 404 || status === 410) return 'gone'
    const isForNow = status === 429 || status >= 500
    if (!isForNow || attempt === 2) return fail(`HTTP ${status}`)
    await wait(PAUSE_MS)
  }
}
