import { describe, expect, it, vi } from 'vitest'

import { handleSignedUrl, type SignedUrlDeps } from './handler.ts'

const PATH = 'prescription/00000000-0000-4000-8000-000000000001.webp'
const NOW = Date.UTC(2026, 11, 24)

const ask = (body: unknown) =>
  new Request('https://functions.test/signed-media-url', { method: 'POST', body: JSON.stringify(body) })

function setup(allowed: boolean, signedIn = true) {
  const canRead = vi.fn(async () => allowed)
  const deps: SignedUrlDeps = {
    signIn: async () => (signedIn ? { canRead } : null),
    sign: async (path, expiresAt) => `https://cdn.test/${path}?expires=${expiresAt}`,
    now: () => NOW,
  }
  return { deps, canRead }
}

const answer = async (response: Response) => ({ status: response.status, body: await response.json() })

describe('handleSignedUrl', () => {
  it('gives a link of 10 minutes for a file the user may read', async () => {
    const { deps, canRead } = setup(true)
    const expiresAt = NOW / 1000 + 600
    const response = await handleSignedUrl(ask({ path: PATH }), deps)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await answer(response)).toEqual({
      status: 200,
      body: { url: `https://cdn.test/${PATH}?expires=${expiresAt}`, expiresAt },
    })
    expect(canRead).toHaveBeenCalledWith(PATH)
  })

  it('answers the same for a forbidden file and a missing one', async () => {
    expect(await answer(await handleSignedUrl(ask({ path: PATH }), setup(false).deps))).toEqual({
      status: 404,
      body: { code: 'media_not_found' },
    })
  })

  it('refuses a request without a session', async () => {
    expect(await answer(await handleSignedUrl(ask({ path: PATH }), setup(true, false).deps))).toEqual({
      status: 401,
      body: { code: 'not_authenticated' },
    })
  })

  it.each([
    { path: 'store_logo/00000000-0000-4000-8000-000000000001.webp' },
    { path: `../${PATH}` },
    { path: `${PATH}?x=1` },
    { path: 5 },
    {},
    null,
  ])('never signs %j', async (body) => {
    const { deps, canRead } = setup(true)
    expect((await handleSignedUrl(ask(body), deps)).status).toBe(404)
    expect(canRead).not.toHaveBeenCalled()
  })
})
