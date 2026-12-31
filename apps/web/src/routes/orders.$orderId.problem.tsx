import { MY_ORDERS_KEY } from '@laffa/api'
import { createFileRoute } from '@tanstack/react-router'

import { pageTitle } from '../lib/head'

/** The page of the order shows the form. */
export const Route = createFileRoute('/orders/$orderId/problem')({
  head: ({ match }) => {
    // Known if the form was opened from the page of its order.
    const about = match.context.queryClient.getQueryData<{ kind: string }>([...MY_ORDERS_KEY, 'one', match.params.orderId])
    return pageTitle(match.context.bootstrap.locale, (t) => t(about?.kind === 'service' ? 'complaint.craftAsk' : 'complaint.ask'))
  },
})
