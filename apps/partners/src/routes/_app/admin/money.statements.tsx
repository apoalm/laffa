import { isMonth } from '@laffa/shared'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { StatementsPage } from '../../../features/admin/money/statements-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/money/statements')({
  // Without one, the page opens with the last month that is over.
  validateSearch: z.object({ month: z.string().refine(isMonth).optional().catch(undefined) }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.money')),
  component: () => <StatementsPage month={Route.useSearch().month} />,
})
