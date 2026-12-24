import { loginRedirect, loginSearchSchema } from '@laffa/web-core/auth/login-page'
import { useLoginStore } from '@laffa/web-core/auth/login-store'
import { LoginPage } from '@laffa/web-core/components/login-page'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/login')({
  validateSearch: loginSearchSchema,
  beforeLoad: ({ context, search, location }) => {
    const target = loginRedirect({
      search,
      bootstrap: context.bootstrap,
      login: useLoginStore.getState(),
      trail: location.state.loginTrail,
      site: context.site,
    })
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.guest.signIn')),
  component: CustomerLogin,
})

function CustomerLogin() {
  const search = Route.useSearch()
  const bootstrap = Route.useRouteContext({ select: (context) => context.bootstrap })
  const navigate = useNavigate()
  return <LoginPage search={search} bootstrap={bootstrap} onBrowseAsGuest={() => void navigate({ to: '/' })} />
}
