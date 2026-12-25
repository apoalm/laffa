import { describe, expect, it, vi } from 'vitest'

import { deleteFile, signUrl, uploadFile } from './bunny.ts'

const zone = { host: 'storage.bunnycdn.com', name: 'laffa-test', accessKey: 'very-secret' }

describe('uploadFile', () => {
  it('puts the bytes under the zone, with the key in a header and a checksum', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }))
    const body = new TextEncoder().encode('abc')
    await uploadFile(zone, 'store_logo/1.webp', body, fetcher)

    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe('https://storage.bunnycdn.com/laffa-test/store_logo/1.webp')
    expect(init?.method).toBe('PUT')
    expect(init?.body).toBe(body)
    expect(new Headers(init?.headers).get('AccessKey')).toBe('very-secret')
    // The well-known SHA-256 of "abc", in the upper case that bunny.net asks for.
    expect(new Headers(init?.headers).get('Checksum')).toBe(
      'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD',
    )
  })

  it.each([200, 400, 401, 500])('fails on %i, without the key in the message', async (status) => {
    const fetcher = async () => new Response('very-secret', { status })
    const error = await uploadFile(zone, 'a/b.webp', new Uint8Array([1]), fetcher).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect(String(error)).toContain(String(status))
    expect(String(error)).not.toContain('very-secret')
  })
})

describe('signUrl', () => {
  it('matches the "plain" example of bunny.net', async () => {
    // https://github.com/BunnyWay/BunnyCDN.TokenAuthentication/blob/master/e2e/vectors.json
    await expect(
      signUrl({
        host: 'token-tester.b-cdn.net',
        path: '300kb.jpg',
        tokenKey: 'SecurityKey',
        expiresAt: 1598024587,
      }),
    ).resolves.toBe(
      'https://token-tester.b-cdn.net/300kb.jpg?token=HS256-o10JRWlsAItyAsdKS6jJKjabHN4FrFsplDHPV1idcX4&expires=1598024587',
    )
  })
})

describe('deleteFile', () => {
  const path = 'product_image/6f9619ff-8b86-4011-b42d-00c04fc964ff.webp'

  it('deletes one file of the zone', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
    await deleteFile(zone, path, fetcher)
    const [url, init] = fetcher.mock.calls[0] ?? []
    expect(url).toBe(`https://storage.bunnycdn.com/laffa-test/${path}`)
    expect(init?.method).toBe('DELETE')
    expect(new Headers(init?.headers).get('AccessKey')).toBe('very-secret')
  })

  it('is content if the file is gone already', async () => {
    await expect(deleteFile(zone, path, async () => new Response(null, { status: 404 }))).resolves.toBeUndefined()
  })

  it.each([400, 401, 500])('fails on %i, without the key in the message', async (status) => {
    const error = await deleteFile(zone, path, async () => new Response('very-secret', { status })).catch((e: unknown) => e)
    expect(String(error)).toContain(String(status))
    expect(String(error)).not.toContain('very-secret')
  })

  it('fails without a connection', async () => {
    await expect(deleteFile(zone, path, () => Promise.reject(new TypeError('fetch failed')))).rejects.toThrow('fetch failed')
  })

  // bunny.net deletes everything in a folder with one request.
  it.each(['', '/', 'product_image/', 'product_image', `../other-zone/${path}`, `${path}/`, `${path}?allowRootDelete=true`])(
    'never sends a request for "%s"',
    async (wrong) => {
      const fetcher = vi.fn<typeof fetch>()
      await expect(deleteFile(zone, wrong, fetcher)).rejects.toThrow('not the path of a file')
      expect(fetcher).not.toHaveBeenCalled()
    },
  )
})
