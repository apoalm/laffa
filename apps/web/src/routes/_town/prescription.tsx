import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { SendPage } from '../../features/prescription/send-page'
import { pageTitle } from '../../lib/head'

const id = z.guid().optional().catch(undefined)

export const Route = createFileRoute('/_town/prescription')({
  ssr: 'data-only',
  /** The pharmacy it goes to, and an old request whose photos are sent again. */
  validateSearch: z.object({ store: id, again: id }),
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('rx.title')),
  component: Send,
})

function Send() {
  const { store, again } = Route.useSearch()
  // Another request to start from is another form.
  return <SendPage key={again ?? ''} storeId={store ?? null} againId={again ?? null} />
}
