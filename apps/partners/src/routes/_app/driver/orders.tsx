import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { DRIVER_TABS } from '../../../features/driver/orders/order-state'
import { DriverOrdersPage } from '../../../features/driver/orders/orders-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/driver/orders')({
  // Without one, the page opens with what matters more: the orders in hand, or those to take.
  validateSearch: z.object({ tab: z.enum(DRIVER_TABS).optional().catch(undefined) }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('driver.nav.orders')),
  component: Orders,
})

function Orders() {
  const isOpen = useChildMatches().length > 0
  return <DriverOrdersPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
