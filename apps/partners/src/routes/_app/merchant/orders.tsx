import { ORDER_TABS } from '@laffa/api'
import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { OrdersPage } from '../../../features/merchant/orders/orders-page'
import { CHAT_VIEWS } from '../../../features/orders/chat-detail'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/orders')({
  validateSearch: z.object({
    tab: z.enum(ORDER_TABS).default('new').catch('new'),
    /** Which half of an order with a chat a phone shows. */
    view: z.enum(CHAT_VIEWS).optional().catch(undefined),
  }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.nav.orders')),
  component: Orders,
})

function Orders() {
  const isOpen = useChildMatches().length > 0
  return <OrdersPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
