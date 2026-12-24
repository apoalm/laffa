import { WrongAppPage } from '@laffa/web-core/components/wrong-app-page'
import { createFileRoute } from '@tanstack/react-router'
import { Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { readEnv } from '../env'
import { wrongAppRedirect } from '../features/account/account-access'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/wrong-app')({
  beforeLoad: ({ context }) => {
    const target = wrongAppRedirect(context.bootstrap.profile)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wrongApp.title')),
  component: WrongApp,
})

function WrongApp() {
  const { t } = useTranslation()
  return (
    <WrongAppPage
      profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })}
      icon={Store}
      title={t('wrongApp.title')}
      description={t('wrongApp.body')}
      link={{ href: readEnv().VITE_PARTNERS_URL, label: t('wrongApp.openPartners') }}
      homeLabel={t('wrongApp.guest')}
    />
  )
}
