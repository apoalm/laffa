import { directionOf, type Locale } from '@laffa/shared'

import { THEME_COLOR } from '../lib/head'
import worker from './worker.js?raw'

// Two files that each site serves from its root. They are written once, here.

/** The service worker, at /sw.js. A worker rules the folder that it comes from, so it has to be the root. */
export const workerResponse = () =>
  new Response(worker, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache' } })

/** What an iPhone needs to put the site on the home screen as an app, and only there it allows notifications. Nothing works offline. */
export function manifestResponse(request: Request, nameIn: (locale: Locale) => string): Response {
  const locale: Locale = new URL(request.url).searchParams.get('lang') === 'en' ? 'en' : 'ar'
  const name = nameIn(locale)
  const manifest = {
    id: '/', start_url: '/', scope: '/', display: 'standalone', name, short_name: name, lang: locale, dir: directionOf(locale),
    theme_color: THEME_COLOR, background_color: THEME_COLOR,
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  }
  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
