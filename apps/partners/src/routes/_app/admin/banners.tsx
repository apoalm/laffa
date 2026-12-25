import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { BannersPage } from '../../../features/admin/banners/banners-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/banners')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.banners')),
  component: Banners,
})

function Banners() {
  const isOpen = useChildMatches().length > 0
  return <BannersPage detail={isOpen ? <Outlet /> : null} />
}
