import { townTradesQuery } from '@laffa/api'
import { getPublicClient, prefetchPage } from '@laffa/web-core/lib/public-client'
import { createFileRoute, useLocation, useRouter } from '@tanstack/react-router'
import { z } from 'zod'

import { RequestPage } from '../../features/services/request-page'
import { type Step, STEPS } from '../../features/services/use-request'
import { pageTitle } from '../../lib/head'

declare module '@tanstack/react-router' {
  interface HistoryState {
    /** The step before this one is the page before. */
    isStepOpenedHere?: boolean
  }
}

export const Route = createFileRoute('/_town/services')({
  // What was written before waits in the browser.
  ssr: 'data-only',
  validateSearch: z.object({
    step: z.literal(STEPS).optional().catch(undefined),
    trade: z.number().int().positive().optional().catch(undefined),
  }),
  loader: async ({ context }) => {
    if (!context.place) return
    await prefetchPage(context.queryClient, [townTradesQuery(getPublicClient(context.site.supabase()), context.place.centerId)])
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('services.title')),
  component: Services,
})

function Services() {
  const { step = 1, trade } = Route.useSearch()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const isOpenedHere = useLocation({ select: ({ state }) => state.isStepOpenedHere === true })
  const linkOf = (next: Step) => ({ search: { step: next === 1 ? undefined : next, trade } })
  return (
    <RequestPage
      step={step}
      tradeId={trade ?? null}
      onStep={(next, isCorrection) => void navigate({ ...linkOf(next), replace: isCorrection, state: { isStepOpenedHere: !isCorrection } })}
      onBack={(from) => (isOpenedHere ? router.history.back() : void navigate({ ...linkOf((from - 1) as Step), replace: true }))}
      onTrade={(id) => void navigate({ search: (old) => ({ ...old, trade: id }), replace: true, resetScroll: false })}
    />
  )
}
