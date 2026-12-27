import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { COMPLAINT_TABS } from '../../../features/admin/complaints/complaint-look'
import { ComplaintsPage } from '../../../features/admin/complaints/complaints-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/complaints')({
  validateSearch: z.object({ tab: z.enum(COMPLAINT_TABS).default('open').catch('open') }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.complaints')),
  component: Complaints,
})

function Complaints() {
  const isOpen = useChildMatches().length > 0
  return <ComplaintsPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
