import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { CatalogPage } from '../../../features/admin/catalog/catalog-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/trades')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.sections')),
  component: Trades,
})

function Trades() {
  const isOpen = useChildMatches().length > 0
  return <CatalogPage list="trades" detail={isOpen ? <Outlet /> : null} />
}
