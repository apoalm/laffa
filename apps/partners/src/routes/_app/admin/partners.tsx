import { PARTNER_TABS } from '@laffa/api'
import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { PartnersPage } from '../../../features/admin/partners/partners-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/partners')({
  validateSearch: z.object({ tab: z.enum(PARTNER_TABS).default('waiting').catch('waiting') }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.partners')),
  component: Partners,
})

function Partners() {
  const isOpen = useChildMatches().length > 0
  return <PartnersPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
