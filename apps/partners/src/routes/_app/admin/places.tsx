import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { PlacesPage } from '../../../features/admin/places/places-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/places')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.places')),
  component: Places,
})

function Places() {
  const isOpen = useChildMatches().length > 0
  return <PlacesPage detail={isOpen ? <Outlet /> : null} />
}
