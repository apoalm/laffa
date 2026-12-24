import { LoginFlow, type LoginFlowProps } from '@laffa/ui/auth/login-flow'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useMemo } from 'react'

import logo from '../assets/logo.webp'
import { createLogin } from '../auth/login'
import { isProfileUnknown, type LoginSearch } from '../auth/login-page'
import { rememberCode, useLoginStore } from '../auth/login-store'
import { useRememberedCode } from '../auth/remembered-code'
import type { Bootstrap } from '../lib/bootstrap'
import { useSite } from '../site'
import { ConnectionProblem } from './connection-problem'
import { LanguageButton } from './language-button'
import { Page } from './page'

type LoginPageProps = Pick<LoginFlowProps, 'onBrowseAsGuest'> & { search: LoginSearch; bootstrap: Bootstrap }

export function LoginPage({ search, bootstrap, onBrowseAsGuest }: LoginPageProps) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const site = useSite()
  const login = useMemo(() => createLogin(router, queryClient, site), [router, queryClient, site])
  const store = useLoginStore()
  const { phone, codesSentAt, form } = store
  useRememberedCode(search, bootstrap.profile !== null)

  if (isProfileUnknown({ search, bootstrap, login: store })) return <ConnectionProblem />
  return (
    <Page>
      <LoginFlow
        key={form}
        {...login}
        surface={site.surface}
        step={search.step ?? 'welcome'}
        // After a reload the number is only in the profile, and the password manager needs it.
        session={{ phone: phone ?? bootstrap.profile?.phone ?? null, codesSentAt }}
        onPhoneChange={(chosen) => useLoginStore.setState({ phone: chosen })}
        onCodeSent={rememberCode}
        userId={bootstrap.profile?.id ?? null}
        locale={bootstrap.locale}
        logoSrc={logo}
        headerEnd={<LanguageButton />}
        onBrowseAsGuest={onBrowseAsGuest}
      />
    </Page>
  )
}
