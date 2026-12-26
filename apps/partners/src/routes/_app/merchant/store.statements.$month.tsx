import { createFileRoute } from '@tanstack/react-router'

import { StatementPage } from '../../../features/merchant/statements/statement-page'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/merchant/store/statements/$month')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('merchant.statements.title')),
  component: OpenStatement,
})

function OpenStatement() {
  const { month } = Route.useParams()
  return <StatementPage key={month} month={month} />
}
