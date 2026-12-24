import { loginRedirect, loginSearchSchema } from '@laffa/web-core/auth/login-page'
import { useLoginStore } from '@laffa/web-core/auth/login-store'
import { LoginPage } from '@laffa/web-core/components/login-page'
import { createFileRoute } from '@tanstack/react-router'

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
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('auth.welcome.signIn')),
  component: PartnerLogin,
})

function PartnerLogin() {
  const bootstrap = Route.useRouteContext({ select: (context) => context.bootstrap })
  return <LoginPage search={Route.useSearch()} bootstrap={bootstrap} />
}
