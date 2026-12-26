import { isMonth } from '@laffa/shared'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { RewardsPage } from '../../../features/admin/rewards/rewards-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/rewards')({
  // Without one, the report is that of this month.
  validateSearch: z.object({ month: z.string().refine(isMonth).optional().catch(undefined) }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.rewards')),
  component: () => <RewardsPage month={Route.useSearch().month} />,
})
