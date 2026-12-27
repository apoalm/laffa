import { createFileRoute } from '@tanstack/react-router'

import { CustomerPage } from '../../../features/admin/customers/customer-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/admin/customers/$customerId')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('admin.customer.open')),
  component: OpenCustomer,
})

function OpenCustomer() {
  const { customerId } = Route.useParams()
  return <CustomerPage key={customerId} id={customerId} />
}
