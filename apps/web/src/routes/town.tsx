import { safeRedirect } from '@laffa/shared'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { townsQuery } from '../features/place/place'
import { TownPage } from '../features/place/town-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/town')({
  validateSearch: z.object({ to: z.string().optional().catch(undefined) }),
  loader: ({ context }) => prefetchPage(context.queryClient, [townsQuery(getPublicClient(context.site.supabase()))]),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('place.town')),
  component: ChooseTown,
})

function ChooseTown() {
  return <TownPage to={safeRedirect(Route.useSearch({ select: ({ to }) => to }))} />
}
