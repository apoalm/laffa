import { createFileRoute, getRouteApi } from '@tanstack/react-router'

import { CraftsmanAccount } from '../../../features/craftsman/account'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/craftsman/account')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('craftsman.nav.account')),
  component: Account,
})

const app = getRouteApi('/_app/craftsman')

function Account() {
  const profile = app.useRouteContext({ select: (context) => context.bootstrap.profile })
  return profile && <CraftsmanAccount profile={profile} />
}
