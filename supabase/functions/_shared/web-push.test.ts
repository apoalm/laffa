import { describe, expect, it } from 'vitest'

import { encryptPush, fromBase64Url, toBase64Url, vapidHeader } from './web-push.ts'

// The example of RFC 8291, section 5 and appendix A.
const RFC = {
  text: 'When I grow up, I want to be a watermelon',
  device: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
  sender: { publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' },
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
}

describe('encryptPush', () => {
  it('writes the bytes of the example in the standard', async () => {
    const body = await encryptPush(RFC.device, RFC.text, { salt: fromBase64Url(RFC.salt), ...RFC.sender })
    expect(toBase64Url(body)).toBe(RFC.body)
  })

  it('uses another key and another salt for each message', async () => {
    const [one, two] = [await encryptPush(RFC.device, RFC.text), await encryptPush(RFC.device, RFC.text)]
    // The salt is the first 16 bytes, and the key of the sender begins at 21.
    expect(toBase64Url(one.slice(0, 16))).not.toBe(toBase64Url(two.slice(0, 16)))
    expect(toBase64Url(one.slice(21, 86))).not.toBe(toBase64Url(two.slice(21, 86)))
  })

  it('refuses a key that is no point of the curve', async () => {
    await expect(encryptPush({ ...RFC.device, p256dh: 'B'.repeat(87) }, 'x')).rejects.toThrow()
  })
})

describe('vapidHeader', () => {
  const NOW = Date.parse('2027-01-01T12:00:00Z')
  const keys = { ...RFC.sender, contact: 'https://laffa.test' }
  const read = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as unknown

  it('says who sends it, to which service, and for twelve hours', async () => {
    const header = await vapidHeader('https://fcm.googleapis.com/fcm/send/secret-address', keys, NOW)
    const [, token, key] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!
    const [head, claims, signature] = token!.split('.')
    expect(key).toBe(RFC.sender.publicKey)
    expect(read(head!)).toEqual({ typ: 'JWT', alg: 'ES256' })
    // Only the service, and not the address of the device.
    expect(read(claims!)).toEqual({ aud: 'https://fcm.googleapis.com', exp: NOW / 1000 + 12 * 3600, sub: 'https://laffa.test' })
    const publicKey = await crypto.subtle.importKey('raw', fromBase64Url(key!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const isValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, publicKey, fromBase64Url(signature!), new TextEncoder().encode(`${head}.${claims}`),
    )
    expect(isValid).toBe(true)
  })
})
