import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fromBase64Url, toBase64Url } from '../_shared/web-push.ts'
import { handlePush, type PushDeps, type PushRow } from './handler.ts'

const SECRET = 'a-long-random-secret-of-the-project'
const NOW = Date.parse('2027-01-01T12:00:00Z')
const ID = '00000000-0000-4000-8000-000000000001'
// The keys of the example in RFC 8291.
const KEYS = {
  publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', contact: 'https://laffa.test',
}
const DEVICE = { publicKey: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', privateKey: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }

const row = (name: string, more: Partial<PushRow> = {}): PushRow => ({
  device_id: `device-${name}`, endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: DEVICE.publicKey, auth: DEVICE.auth,
  locale: 'ar', role: 'customer', kind: 'order_on_way', subject_id: ID, details: { number: 1042 }, seconds_left: 600, ...more,
})
const call = (secret?: string) => new Request('https://functions.test/send-push', { method: 'POST', headers: secret ? { 'x-push-secret': secret } : {} })
const answer = async (response: Response) => ({ status: response.status, body: (await response.json()) as unknown })

/** `batches` is what the database gives, one call after another. `services` is what the browsers' services say to an address. */
function setup(batches: PushRow[][], services: (name: string, attempt: number, init: RequestInit) => Promise<Response> | Response = () => new Response(null, { status: 201 })) {
  const attempts = new Map<string, number>()
  const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const name = String(url).split('/').at(-1)!
    attempts.set(name, (attempts.get(name) ?? 0) + 1)
    return services(name, attempts.get(name)!, init!)
  })
  const waiting = [...batches]
  const deps = { secret: SECRET, keys: KEYS, take: vi.fn(async () => waiting.shift() ?? []), forget: vi.fn(async () => {}), fetcher, now: () => NOW, wait: vi.fn(async () => {}) } satisfies PushDeps
  return { deps, attempts, fetcher }
}

/** What was sent to each address. They go out side by side, so their order says nothing. */
const sentTo = (fetcher: ReturnType<typeof setup>['fetcher']) => new Map(fetcher.mock.calls.map(([url, init]) => [String(url), init!]))

/** Reads a body as the browser of the device does. */
async function open(body: Uint8Array<ArrayBuffer>) {
  const encoder = new TextEncoder()
  const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]))
  const point = fromBase64Url(DEVICE.publicKey)
  const sender = body.slice(21, 86)
  const key = await crypto.subtle.importKey(
    'jwk', { kty: 'EC', crv: 'P-256', x: toBase64Url(point.slice(1, 33)), y: toBase64Url(point.slice(33)), d: DEVICE.privateKey }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits'],
  )
  const senderKey = await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const derive = async (secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), bytes * 8))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: senderKey }, key, 256))
  const secret = await derive(shared, fromBase64Url(DEVICE.auth), join(encoder.encode('WebPush: info\0'), point, sender), 32)
  const content = await derive(secret, body.slice(0, 16), encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await derive(secret, body.slice(0, 16), encoder.encode('Content-Encoding: nonce\0'), 12)
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', content, 'AES-GCM', false, ['decrypt']), body.slice(86)))
  return JSON.parse(new TextDecoder().decode(plain.slice(0, -1))) as unknown
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => void (logged = vi.spyOn(console, 'error').mockImplementation(() => {})))
afterEach(() => logged.mockRestore())

describe('handlePush', () => {
  it('sends what waits to each device, in its language, and only it can read it', async () => {
    const { deps, fetcher } = setup([[row('mona')], [row('john', { locale: 'en' })]])
    expect(await answer(await handlePush(call(SECRET), deps))).toEqual({ status: 200, body: { sent: 2, gone: 0, failed: 0 } })
    const init = sentTo(fetcher).get('https://fcm.googleapis.com/fcm/send/mona')!
    const english = sentTo(fetcher).get('https://fcm.googleapis.com/fcm/send/john')!
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' })
    expect(init.headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '600', Urgency: 'high' })
    expect((init.headers as Record<string, string>).Authorization).toMatch(/^vapid t=.+, k=.+$/)
    expect(await open(init.body as Uint8Array<ArrayBuffer>)).toEqual({
      title: 'طلبك \u2066#1042\u2069 في الطريق', body: 'المندوب استلمه وجايلك.', tag: `order-${ID}`, path: `/orders/${ID}`, lang: 'ar', dir: 'rtl',
    })
    expect(await open(english.body as Uint8Array<ArrayBuffer>)).toMatchObject({ title: 'Order \u2066#1042\u2069 is on the way', lang: 'en', dir: 'ltr' })
  })

  it.each([['no secret', undefined], ['a wrong secret', 'another'], ['a longer secret', `${SECRET}x`]])('refuses a call with %s', async (_, secret) => {
    const { deps, fetcher } = setup([[row('mona')]])
    expect((await handlePush(call(secret), deps)).status).toBe(401)
    expect(deps.take).not.toHaveBeenCalled()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('forgets the devices that a service does not know any more, and no others', async () => {
    const status: Record<string, number> = { gone: 410, unknown: 404, refused: 403, fine: 201 }
    const { deps } = setup([Object.keys(status).map((name) => row(name))], (name) => new Response(null, { status: status[name]! }))
    expect(await answer(await handlePush(call(SECRET), deps))).toEqual({ status: 200, body: { sent: 1, gone: 2, failed: 1 } })
    expect(deps.forget).toHaveBeenCalledWith(['device-gone', 'device-unknown'])
  })

  it('tries once more when a service said no for now', async () => {
    const { deps, attempts } = setup([[row('busy'), row('broken')]], (name, attempt) => new Response(null, { status: name === 'busy' && attempt === 2 ? 201 : name === 'busy' ? 429 : 500 }))
    expect(await answer(await handlePush(call(SECRET), deps))).toEqual({ status: 200, body: { sent: 1, gone: 0, failed: 1 } })
    expect(attempts).toEqual(new Map([['busy', 2], ['broken', 2]]))
    expect(deps.wait).toHaveBeenCalledWith(2000)
    expect(deps.forget).not.toHaveBeenCalled()
  })

  it.each([400, 401, 403, 413])('does not try again after %s: it would be refused again', async (status) => {
    const { deps, attempts } = setup([[row('refused')]], () => new Response(null, { status }))
    expect(await answer(await handlePush(call(SECRET), deps))).toMatchObject({ body: { failed: 1 } })
    expect(attempts.get('refused')).toBe(1)
  })

  it('waits five seconds for a service, so that one that hangs does not hold up the others for long', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    await handlePush(call(SECRET), setup([[row('mona')]]).deps)
    expect(timeout).toHaveBeenCalledWith(5000)
    timeout.mockRestore()
  })

  it('signs once for each service, and again after hours: Apple refuses a new token for each message', async () => {
    const rows = ['a', 'b', 'c'].flatMap((name) => [row(name), row(name, { endpoint: `https://web.push.apple.com/${name}` })])
    const tokens = async (now: number) => {
      const { deps, fetcher } = setup([rows])
      await handlePush(call(SECRET), { ...deps, now: () => now })
      return new Set(fetcher.mock.calls.map(([, init]) => (init as { headers: Record<string, string> }).headers.Authorization))
    }
    const first = await tokens(NOW)
    expect(first.size).toBe(2)
    expect(await tokens(NOW + 5 * 60 * 60 * 1000)).toEqual(first)
    const later = await tokens(NOW + 7 * 60 * 60 * 1000)
    expect(later.size).toBe(2)
    expect([...later].filter((token) => first.has(token))).toEqual([])
  })

  it('does not try again without an answer: it may have arrived', async () => {
    const { deps, attempts, fetcher } = setup([[row('silent'), row('fine')]], (name) => {
      if (name === 'silent') throw new DOMException('The operation timed out.', 'TimeoutError')
      return new Response(null, { status: 201 })
    })
    expect(await answer(await handlePush(call(SECRET), deps))).toEqual({ status: 200, body: { sent: 1, gone: 0, failed: 1 } })
    expect(attempts.get('silent')).toBe(1)
    expect((fetcher.mock.calls[0]![1] as RequestInit).signal).toBeInstanceOf(AbortSignal)
  })

  it('a device with a broken key does not keep the others waiting', async () => {
    const { deps } = setup([[row('broken', { p256dh: 'B'.repeat(87) }), row('fine')]])
    expect(await answer(await handlePush(call(SECRET), deps))).toEqual({ status: 200, body: { sent: 1, gone: 0, failed: 1 } })
  })

  it('never logs an address or a key: whoever has them can write to the device', async () => {
    const { deps } = setup([[row('secret-address', { auth: 'broken secret', device_id: 'one' }), row('other-address', { device_id: 'two' })]], () => { throw new Error('connect https://fcm.googleapis.com/fcm/send/other-address') })
    await handlePush(call(SECRET), deps)
    const text = JSON.stringify(logged.mock.calls.flat().map((one: unknown) => (one instanceof Error ? [one.message, one.stack] : one)))
    expect(logged).toHaveBeenCalled()
    for (const secret of ['secret-address', 'other-address', 'broken secret', DEVICE.publicKey, KEYS.privateKey]) expect(text).not.toContain(secret)
  })

  it('goes on until nothing waits, and stops at some point', async () => {
    const { deps } = setup(Array.from({ length: 50 }, (_, index) => [row(`n${index}`)]))
    expect(await answer(await handlePush(call(SECRET), deps))).toMatchObject({ body: { sent: 10 } })
    expect(deps.take).toHaveBeenCalledTimes(10)
  })

  it('has twenty under way at the most', async () => {
    let underWay: (() => void)[] = []
    let most = 0
    const { deps } = setup([Array.from({ length: 60 }, (_, index) => row(`n${index}`))], async () => {
      await new Promise<void>((resolve) => {
        most = Math.max(most, underWay.push(resolve))
        // Nobody gets an answer before twenty have asked.
        if (underWay.length === 20) setTimeout(() => underWay.splice(0).forEach((answerOne) => answerOne()), 5)
      })
      return new Response(null, { status: 201 })
    })
    expect(await answer(await handlePush(call(SECRET), deps))).toMatchObject({ body: { sent: 60 } })
    expect(most).toBe(20)
    underWay = []
  })

  it.each([['order_new', 'high'], ['order_offer', 'high'], ['stuck_driver', 'high'], ['reward', 'normal'], ['topup_approved', 'normal'], ['subscription_ending', 'normal'], ['complaint_answered', 'normal'], ['account_approved', 'normal']])(
    'wakes a phone that sleeps only for what cannot wait: %s', async (kind, urgency) => {
      const { deps, fetcher } = setup([[row('mona', { kind })]])
      await handlePush(call(SECRET), deps)
      expect((fetcher.mock.calls[0]![1] as RequestInit).headers).toMatchObject({ Urgency: urgency })
    },
  )

  it('lets a service keep only the last word about an order', async () => {
    const { deps, fetcher } = setup([[row('a'), row('b', { kind: 'order_delivered' }), row('c', { subject_id: 'another' })]])
    await handlePush(call(SECRET), deps)
    const topics = ['a', 'b', 'c'].map((name) => (sentTo(fetcher).get(`https://fcm.googleapis.com/fcm/send/${name}`)!.headers as Record<string, string>).Topic!)
    expect(topics[0]).toBe(topics[1])
    expect(topics[2]).not.toBe(topics[0])
    // RFC 8030, section 5.4.
    for (const topic of topics) expect(topic).toMatch(/^[A-Za-z0-9_-]{32}$/)
  })
})
