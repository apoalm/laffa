import { expect, it } from 'vitest'

import { noindex } from './start'

it('keeps every answer of the server out of search engines, also a redirect', async () => {
  const response = new Response(null, { status: 307, headers: { location: '/login' } })
  await noindex.options.server!({ next: async () => ({ response }) } as never)
  expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
  expect(response.headers.get('location')).toBe('/login')
})
