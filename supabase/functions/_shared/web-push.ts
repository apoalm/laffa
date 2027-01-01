// Web Push without a library: RFC 8291 (the message) and RFC 8292 (who sends it). Nothing here is specific to Deno,
// so Vitest can test it against the example of the standard.

const encoder = new TextEncoder()
const KEY = { name: 'ECDH', namedCurve: 'P-256' } as const
const RECORD_SIZE = 4096
const TOKEN_SECONDS = 12 * 3600

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (char) => char.charCodeAt(0))
}

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function join(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((size, part) => size + part.length, 0))
  let offset = 0
  for (const part of parts) {
    all.set(part, offset)
    offset += part.length
  }
  return all
}

/** A pair of keys as they are kept: the public one is a point of 65 bytes, and the private one a number of 32. */
type KeyPair = { publicKey: string; privateKey: string }

/** WebCrypto takes a private key only together with its point. */
function toJwk({ publicKey, privateKey }: KeyPair): JsonWebKey {
  const point = fromBase64Url(publicKey)
  return { kty: 'EC', crv: 'P-256', x: toBase64Url(point.slice(1, 33)), y: toBase64Url(point.slice(33)), d: privateKey }
}

async function derive(secret: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8))
}

/** The body of a push, which only this device can read. The keys are made for each message, and a test passes the ones of the standard. */
export async function encryptPush(
  device: { p256dh: string; auth: string },
  text: string,
  fixed?: KeyPair & { salt: Uint8Array<ArrayBuffer> },
): Promise<Uint8Array<ArrayBuffer>> {
  const sender = fixed
    ? { privateKey: await crypto.subtle.importKey('jwk', toJwk(fixed), KEY, false, ['deriveBits']), point: fromBase64Url(fixed.publicKey) }
    : await crypto.subtle.generateKey(KEY, false, ['deriveBits']).then(async (pair) => ({
        privateKey: pair.privateKey, point: new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)),
      }))
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16))

  const devicePoint = fromBase64Url(device.p256dh)
  const deviceKey = await crypto.subtle.importKey('raw', devicePoint, KEY, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey }, sender.privateKey, 256))
  const secret = await derive(shared, fromBase64Url(device.auth), join(encoder.encode('WebPush: info\0'), devicePoint, sender.point), 32)
  const contentKey = await derive(secret, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await derive(secret, salt, encoder.encode('Content-Encoding: nonce\0'), 12)

  const cipher = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  // The 2 says that this record is the last one.
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, cipher, join(encoder.encode(text), Uint8Array.of(2)))
  const size = new Uint8Array(4)
  new DataView(size.buffer).setUint32(0, RECORD_SIZE)
  return join(salt, size, Uint8Array.of(sender.point.length), sender.point, new Uint8Array(sealed))
}

export type VapidKeys = KeyPair & {
  /** An https address or a mailto link. The services of the browsers see it, and write there if something is wrong. */
  contact: string
}

/** Proves to the service of a browser that we are who the device subscribed to. The same header is good for every device of a service. */
export async function vapidHeader(endpoint: string, keys: VapidKeys, now: number): Promise<string> {
  const part = (value: object) => toBase64Url(encoder.encode(JSON.stringify(value)))
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + TOKEN_SECONDS, sub: keys.contact }
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`
  const key = await crypto.subtle.importKey('jwk', toJwk(keys), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned))
  return `vapid t=${unsigned}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`
}
