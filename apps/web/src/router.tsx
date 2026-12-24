import { ErrorPage, NotFoundPage } from '@laffa/web-core/components/fallback-pages'
import { createQueryClient } from '@laffa/web-core/lib/query-client'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'

import { routeTree } from './routeTree.gen'
import { site } from './site'

/** The server calls it for every request, so nothing here may be shared between visitors. */
export function getRouter() {
  const queryClient = createQueryClient(site)
  const router = createRouter({
    routeTree,
    context: { queryClient, site },
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
    scrollRestoration: true,
  })
  // Sends what the server fetched to the browser, and provides the QueryClient to the tree.
  setupRouterSsrQueryIntegration({ router, queryClient })
  return router
}
