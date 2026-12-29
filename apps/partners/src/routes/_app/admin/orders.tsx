import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { ADMIN_ORDER_TABS } from '../../../features/admin/orders/order-state'
import { AdminOrdersPage } from '../../../features/admin/orders/orders-page'
import { CHAT_VIEWS } from '../../../features/orders/chat-detail'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/orders')({
  validateSearch: z.object({
    tab: z.enum(ADMIN_ORDER_TABS).default('help').catch('help'),
    /** The number that is searched for, in whatever tab it is. */
    number: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional().catch(undefined),
    /** Which half of an order with a chat a phone shows. */
    view: z.enum(CHAT_VIEWS).optional().catch(undefined),
  }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.orders')),
  component: Orders,
})

function Orders() {
  const isOpen = useChildMatches().length > 0
  const { tab, number } = Route.useSearch()
  return <AdminOrdersPage tab={tab} number={number} detail={isOpen ? <Outlet /> : null} />
}
