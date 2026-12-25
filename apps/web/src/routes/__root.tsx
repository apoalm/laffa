import { useFollowSession } from '@laffa/web-core/auth/use-follow-session'
import { Document } from '@laffa/web-core/components/document'
import { bootstrapQuery } from '@laffa/web-core/lib/bootstrap-client'
import { rootHead } from '@laffa/web-core/lib/head'
import { useBootstrapRecovery } from '@laffa/web-core/lib/use-bootstrap-recovery'
import type { RouterContext } from '@laffa/web-core/site'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { readPlace } from '../features/place/place-cookie'
import { createAppI18n } from '../lib/i18n'

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => ({
    bootstrap: await context.queryClient.ensureQueryData(bootstrapQuery),
    place: readPlace(),
    renderedAt: Date.now(),
  }),
  head: ({ match }) => rootHead(createAppI18n, match.context.bootstrap?.locale),
  shellComponent: Shell,
  component: Root,
})

function Shell({ children }: { children: ReactNode }) {
  return <Document createI18n={createAppI18n}>{children}</Document>
}

function Root() {
  useBootstrapRecovery()
  useFollowSession()
  return <Outlet />
}
