import { createFileRoute } from '@tanstack/react-router'

import { pageTitle } from '../lib/head'

/** The page of the order shows the form. */
export const Route = createFileRoute('/orders/$orderId/problem')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('complaint.ask')),
})
