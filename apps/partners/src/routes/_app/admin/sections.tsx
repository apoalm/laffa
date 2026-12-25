import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { CatalogPage } from '../../../features/admin/catalog/catalog-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/sections')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.sections')),
  component: Sections,
})

function Sections() {
  const isOpen = useChildMatches().length > 0
  return <CatalogPage list="sections" detail={isOpen ? <Outlet /> : null} />
}
