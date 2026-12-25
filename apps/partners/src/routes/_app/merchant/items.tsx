import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { ItemsPage } from '../../../features/merchant/items/items-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/items')({
  validateSearch: z.object({ category: z.string().optional().catch(undefined), q: z.string().optional().catch(undefined) }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.nav.items')),
  component: Items,
})

function Items() {
  const isOpen = useChildMatches().length > 0
  return <ItemsPage filter={Route.useSearch()} detail={isOpen ? <Outlet /> : null} />
}
