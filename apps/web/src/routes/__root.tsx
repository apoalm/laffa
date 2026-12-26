import { useFollowSession } from '@laffa/web-core/auth/use-follow-session'
import { Document } from '@laffa/web-core/components/document'
import { bootstrapQuery } from '@laffa/web-core/lib/bootstrap-client'
import { rootHead } from '@laffa/web-core/lib/head'
import { useBootstrapRecovery } from '@laffa/web-core/lib/use-bootstrap-recovery'
import type { RouterContext } from '@laffa/web-core/site'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { type ReactNode, useEffect } from 'react'

import { useOwnDraftOnly } from '../features/address/address-draft'
import { followCart } from '../features/cart/cart-store'
import { useOwnDiscount } from '../features/cart/use-own-discount'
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

/** Above the cart, or the menu, at the bottom of a phone. */
const TOAST_OFFSET = { bottom: 80 }

function Shell({ children }: { children: ReactNode }) {
  return <Document createI18n={createAppI18n} toastOffset={TOAST_OFFSET}>{children}</Document>
}

function Root() {
  useBootstrapRecovery()
  useFollowSession()
  useEffect(followCart, [])
  useOwnDraftOnly()
  useOwnDiscount()
  return <Outlet />
}
