import { Button } from '@laffa/ui/components/button'
import { createFileRoute } from '@tanstack/react-router'
import { Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { readEnv } from '../env'
import { wrongAppRedirect } from '../features/account/account-access'
import { useSignOut } from '../features/auth/use-sign-out'
import { StatusPage } from '../features/layout/status-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/wrong-app')({
  beforeLoad: ({ context }) => {
    const target = wrongAppRedirect(context.bootstrap.profile)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wrongApp.title')),
  component: WrongAppPage,
})

function WrongAppPage() {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  return (
    <StatusPage icon={Store} tone="navy" title={t('wrongApp.title')} description={t('wrongApp.body')}>
      <Button asChild block>
        <a href={readEnv().VITE_PARTNERS_URL}>{t('wrongApp.openPartners')}</a>
      </Button>
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('wrongApp.guest')}
      </Button>
    </StatusPage>
  )
}
