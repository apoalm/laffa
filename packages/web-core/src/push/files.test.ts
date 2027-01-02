import { expect, it } from 'vitest'

import { manifestResponse, workerResponse } from './files'

it('gives the worker as a script that the browser asks for again', async () => {
  const response = workerResponse()
  expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
  // Otherwise an old worker could stay for a day.
  expect(response.headers.get('cache-control')).toBe('no-cache')
  expect(await response.text()).toContain('notificationclick')
})

it.each([['?lang=ar', 'لفه', 'ar', 'rtl'], ['?lang=en', 'Laffa', 'en', 'ltr'], ['', 'لفه', 'ar', 'rtl'], ['?lang=fr', 'لفه', 'ar', 'rtl']])(
  'names the icon on a home screen in the language of the page: %s', async (query, name, lang, dir) => {
    const response = manifestResponse(new Request(`https://laffa.test/manifest.webmanifest${query}`), (locale) => (locale === 'ar' ? 'لفه' : 'Laffa'))
    expect(response.headers.get('content-type')).toBe('application/manifest+json; charset=utf-8')
    // An iPhone before iOS 26 opens it as an app, and so lets it ask for notifications, only with "standalone".
    expect(await response.json()).toMatchObject({ id: '/', start_url: '/', scope: '/', display: 'standalone', name, short_name: name, lang, dir })
  },
)
