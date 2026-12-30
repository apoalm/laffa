import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { CRAFT_TABS } from '../../../features/craftsman/jobs/job-state'
import { CraftJobsPage } from '../../../features/craftsman/jobs/jobs-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/requests')({
  // Without one, the page opens with what matters more: the requests in hand, or those to take.
  validateSearch: z.object({ tab: z.enum(CRAFT_TABS).optional().catch(undefined) }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('craftsman.nav.requests')),
  component: Requests,
})

function Requests() {
  const isOpen = useChildMatches().length > 0
  return <CraftJobsPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
