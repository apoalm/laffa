import { createFileRoute } from '@tanstack/react-router'

import { pageTitle } from '../lib/head'

/** What others said about the craftsman of a request. Its page shows them. */
export const Route = createFileRoute('/orders/$orderId/reviews')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('review.list')),
})
