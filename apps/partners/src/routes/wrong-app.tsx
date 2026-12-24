import { WrongAppPage } from '@laffa/web-core/components/wrong-app-page'
import { createFileRoute } from '@tanstack/react-router'
import { ShoppingBag } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { readEnv } from '../env'
import { guard } from '../lib/guard'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/wrong-app')({
  beforeLoad: guard,
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('wrongApp.title')),
  component: WrongApp,
})

function WrongApp() {
  const { t } = useTranslation()
  return (
    <WrongAppPage
      profile={Route.useRouteContext({ select: (context) => context.bootstrap.profile })}
      icon={ShoppingBag}
      title={t('wrongApp.title')}
      description={t('wrongApp.body')}
      link={{ href: readEnv().VITE_WEB_URL, label: t('wrongApp.openWeb') }}
      homeLabel={t('wrongApp.otherNumber')}
    />
  )
}
