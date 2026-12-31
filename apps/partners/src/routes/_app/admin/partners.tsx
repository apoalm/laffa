import { CHAT_FILTERS, PARTNER_TABS } from '@laffa/api'
import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { PartnersPage } from '../../../features/admin/partners/partners-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/partners')({
  validateSearch: z.object({
    tab: z.enum(PARTNER_TABS).default('waiting').catch('waiting'),
    /** Which chats of a pharmacy are listed. Without it, its page shows the terms. */
    chats: z.enum(CHAT_FILTERS).optional().catch(undefined),
    /** The reviews of a store or a craftsman, in the place of the terms. */
    reviews: z.literal(true).optional().catch(undefined),
  }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.partners')),
  component: Partners,
})

function Partners() {
  const isOpen = useChildMatches().length > 0
  return <PartnersPage tab={Route.useSearch().tab} detail={isOpen ? <Outlet /> : null} />
}
