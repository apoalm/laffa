import { fileURLToPath } from 'node:url'

import { createServer, isRunnableDevEnvironment, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// Each site as TanStack Start runs it, from the request to the response. A setting of the whole
// server, such as a start instance, shows its effect only here.

type Handler = { default: { fetch(request: Request): Promise<Response> } }

/** What the browser sends for `setLocale({ data: 'en' })`. */
const ENGLISH = '{"t":{"t":10,"i":0,"p":{"k":["data"],"v":[{"t":1,"s":"en"}]},"o":0},"f":63,"m":[]}'

describe.each([
  { site: 'web', robots: null, pages: { '/': 307, '/town': 200, '/account': 200, '/nothing-here': 404 } },
  { site: 'partners', robots: 'noindex, nofollow', pages: { '/': 307, '/login': 200, '/nothing-here': 404 } },
])('the server of $site', ({ site, robots, pages }) => {
  const origin = 'http://localhost:3000'
  let vite: ViteDevServer
  let send: (path: string, init?: RequestInit) => Promise<Response>
  let setLocaleUrl: string

  beforeAll(async () => {
    // These win over a local .env file.
    for (const name of ['VITE_SUPABASE_URL', 'VITE_WEB_URL', 'VITE_PARTNERS_URL']) vi.stubEnv(name, 'https://laffa.test')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'key')
    vi.stubEnv('VITE_MEDIA_HOST', 'cdn.laffa.test')
    // Guests only need the settings.
    vi.stubGlobal('fetch', async () => Response.json({ default_locale: 'ar', support_phone: null }))
    vite = await createServer({
      root: fileURLToPath(new URL(`../../../../apps/${site}`, import.meta.url)),
      logLevel: 'error',
      server: { middlewareMode: true, ws: false, watch: null },
    })
    const { ssr } = vite.environments
    if (!isRunnableDevEnvironment(ssr!)) throw new Error('The server code cannot run here.')
    const { default: handler } = await ssr.runner.import<Handler>('@tanstack/react-start/server-entry')
    const { setLocale } = await ssr.runner.import<{ setLocale: { url: string } }>('/src/lib/locale.functions.ts')
    setLocaleUrl = setLocale.url
    send = (path, init) => handler.fetch(new Request(origin + path, init))
    // The first page loads the code of the site, which takes longer than a test may.
    await send('/nothing-here')
  }, 60_000)
  afterAll(async () => {
    await vite.close()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  const choose = (headers: Record<string, string>) =>
    send(setLocaleUrl, {
      method: 'POST',
      body: ENGLISH,
      headers: { 'content-type': 'application/json', 'x-tsr-serverFn': 'true', ...headers },
    })

  it.each([
    ['sec-fetch-site', 'cross-site'],
    ['origin', 'https://evil.example'],
  ])(
    'refuses a server function call from another site (%s: %s)',
    async (header, value) => {
      const response = await choose({ [header]: value })
      expect(response.status).toBe(403)
      expect(response.headers.get('set-cookie')).toBeNull()
    },
  )

  it('answers a server function call of its own', async () => {
    const response = await choose({ 'sec-fetch-site': 'same-origin', origin })
    expect(response.status).toBe(200)
    expect(response.headers.get('set-cookie')).toContain('laffa_locale=en')
  })

  it(`tells search engines with every page and redirect: ${robots}`, async () => {
    for (const [path, status] of Object.entries(pages)) {
      const response = await send(path)
      expect(response.status, path).toBe(status)
      expect(response.headers.get('x-robots-tag'), path).toBe(robots)
      expect(response.headers.get('cache-control')).toBe('private, no-store')
    }
  })
})
