import { createMiddleware, createStart } from '@tanstack/react-start'

/** The partners site has nothing for search engines. The meta tag covers pages only, and this covers every answer. */
export const noindex = createMiddleware().server(async ({ next }) => {
  const result = await next()
  result.response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return result
})

export const startInstance = createStart(() => ({ requestMiddleware: [noindex] }))
