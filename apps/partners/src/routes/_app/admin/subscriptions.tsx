import { SUBSCRIPTION_GROUPS } from '@laffa/api'
import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { SubscriptionsPage } from '../../../features/admin/subscriptions/subscriptions-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/subscriptions')({
  validateSearch: z.object({ tab: z.enum(SUBSCRIPTION_GROUPS).default('follow').catch('follow') }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.subscriptions.title')),
  component: Subscriptions,
})

function Subscriptions() {
  const isOpen = useChildMatches().length > 0
  return <SubscriptionsPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
