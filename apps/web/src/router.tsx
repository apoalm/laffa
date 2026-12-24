import { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'

import { ErrorPage, NotFoundPage } from './features/layout/fallback-pages'
import { routeTree } from './routeTree.gen'

/** The server calls it for every request, so nothing here may be shared between visitors. */
export function getRouter() {
  const queryClient = new QueryClient()
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    scrollRestoration: true,
  })
  // Sends what the server fetched to the browser, and provides the QueryClient to the tree.
  setupRouterSsrQueryIntegration({ router, queryClient })
  return router
}
