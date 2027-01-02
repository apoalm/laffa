import { useFollowSession } from '@laffa/web-core/auth/use-follow-session'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { Document } from '@laffa/web-core/components/document'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { bootstrapQuery } from '@laffa/web-core/lib/bootstrap-client'
import { rootHead } from '@laffa/web-core/lib/head'
import { useBootstrapRecovery } from '@laffa/web-core/lib/use-bootstrap-recovery'
import { NotificationsProvider } from '@laffa/web-core/notifications/use-notifications'
import { PushProvider } from '@laffa/web-core/push/use-push'
import type { RouterContext } from '@laffa/web-core/site'
import { createRootRouteWithContext, Outlet, useMatch } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { createAppI18n } from '../lib/i18n'

export const Route = createRootRouteWithContext<RouterContext>()({
  beforeLoad: async ({ context }) => ({
    bootstrap: await context.queryClient.ensureQueryData(bootstrapQuery),
  }),
  head: ({ match }) => {
    const { meta, links } = rootHead(createAppI18n, match.context.bootstrap?.locale)
    return { meta: [...meta, { name: 'robots', content: 'noindex, nofollow' }], links }
  },
  shellComponent: Shell,
  component: Root,
})

function Shell({ children }: { children: ReactNode }) {
  // Work is done with the buttons at the bottom, so nothing may cover them.
  return (
    <Document createI18n={createAppI18n} toasts="top-center">
      {children}
    </Document>
  )
}

function Root() {
  useBootstrapRecovery()
  useFollowSession()
  const isUnknown = Route.useRouteContext({ select: (context) => isAccountUnknown(context.bootstrap) })
  // Signing in must stay possible, and that page knows which of its steps need the account.
  const isLogin = useMatch({ from: '/login', shouldThrow: false }) !== undefined
  return (
    <PushProvider>
      <NotificationsProvider>{isUnknown && !isLogin ? <ConnectionProblem /> : <Outlet />}</NotificationsProvider>
    </PushProvider>
  )
}
