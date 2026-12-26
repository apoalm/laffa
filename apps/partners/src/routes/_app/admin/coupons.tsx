import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'

import { CouponsPage } from '../../../features/admin/coupons/coupons-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/coupons')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.coupons')),
  component: Coupons,
})

function Coupons() {
  const isOpen = useChildMatches().length > 0
  return <CouponsPage detail={isOpen ? <Outlet /> : null} />
}
