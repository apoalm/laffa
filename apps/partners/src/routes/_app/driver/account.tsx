import { createFileRoute, getRouteApi } from '@tanstack/react-router'

import { DriverAccount } from '../../../features/driver/account'
import { pageTitle } from '../../../lib/head'

export const Route = createFileRoute('/_app/driver/account')({
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('driver.nav.account')),
  component: Account,
})

const app = getRouteApi('/_app/driver')

function Account() {
  const profile = app.useRouteContext({ select: (context) => context.bootstrap.profile })
  return profile && <DriverAccount profile={profile} />
}
