import { LOGIN_STEPS } from '@laffa/shared'
import { LoginFlow } from '@laffa/ui/auth/login-flow'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { useMemo } from 'react'
import { z } from 'zod'

import logo from '../assets/logo.webp'
import { ConnectionProblem } from '../features/auth/connection-problem'
import { createLogin } from '../features/auth/login'
import { isProfileUnknown, loginRedirect } from '../features/auth/login-page'
import { rememberCode, useLoginStore } from '../features/auth/login-store'
import { Page } from '../features/layout/page'
import { LanguageButton } from '../features/locale/language-button'
import { pageTitle } from '../lib/head'

// A value that does not belong is dropped, so an old or edited link still opens the page.
const searchSchema = z.object({
  step: z.enum(LOGIN_STEPS).optional().catch(undefined),
  redirect: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  validateSearch: searchSchema,
  beforeLoad: ({ context, search, location }) => {
    const target = loginRedirect({
      search,
      bootstrap: context.bootstrap,
      login: useLoginStore.getState(),
      trail: location.state.loginTrail,
    })
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.guest.signIn')),
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  const bootstrap = Route.useRouteContext({ select: (context) => context.bootstrap })
  const { queryClient } = Route.useRouteContext()
  const router = useRouter()
  const navigate = useNavigate()
  const login = useMemo(() => createLogin(router, queryClient), [router, queryClient])
  const store = useLoginStore()
  const { phone, codesSentAt, form } = store

  if (isProfileUnknown({ search, bootstrap, login: store })) return <ConnectionProblem />
  return (
    <Page>
      <LoginFlow
        key={form}
        {...login}
        surface="customer"
        step={search.step ?? 'welcome'}
        // After a reload the number is only in the profile, and the password manager needs it.
        session={{ phone: phone ?? bootstrap.profile?.phone ?? null, codesSentAt }}
        onPhoneChange={(chosen) => useLoginStore.setState({ phone: chosen })}
        onCodeSent={rememberCode}
        userId={bootstrap.profile?.id ?? null}
        locale={bootstrap.locale}
        logoSrc={logo}
        headerEnd={<LanguageButton />}
        onBrowseAsGuest={() => void navigate({ to: '/' })}
      />
    </Page>
  )
}
