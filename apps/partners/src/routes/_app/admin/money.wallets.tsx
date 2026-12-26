import { WALLET_SIDES } from '@laffa/api'
import { createFileRoute, Outlet, useChildMatches } from '@tanstack/react-router'
import { z } from 'zod'

import { WalletsPage } from '../../../features/admin/money/wallets-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/money/wallets')({
  validateSearch: z.object({
    side: z.enum(WALLET_SIDES).default('owing').catch('owing'),
    /** Who is looked for, whatever list was open. A phone number arrives as a number. */
    query: z.coerce.string().trim().max(60).optional().catch(undefined),
  }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.nav.money')),
  component: Wallets,
})

function Wallets() {
  const isOpen = useChildMatches().length > 0
  return <WalletsPage {...Route.useSearch()} detail={isOpen ? <Outlet /> : null} />
}
