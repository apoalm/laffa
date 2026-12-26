import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { TopupsPage } from '../../../features/admin/money/topups-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/money/topups')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.money')),
  component: Topups,
})

function Topups() {
  const isOpen = useChildMatches().length > 0
  return <TopupsPage detail={isOpen ? <Outlet /> : null} />
}
