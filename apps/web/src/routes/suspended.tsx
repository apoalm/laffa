import { Button } from '@laffa/ui/components/button'
import { createFileRoute } from '@tanstack/react-router'
import { Lock, Phone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { suspendedRedirect } from '../features/account/account-access'
import { useSignOut } from '../features/auth/use-sign-out'
import { StatusPage } from '../features/layout/status-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/suspended')({
  beforeLoad: ({ context }) => {
    const target = suspendedRedirect(context.bootstrap.profile)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.suspended.title')),
  component: SuspendedPage,
})

function SuspendedPage() {
  const { t } = useTranslation()
  const { supportPhone } = Route.useRouteContext({ select: (context) => context.bootstrap })
  const signOut = useSignOut({ goHome: true })
  return (
    <StatusPage
      icon={Lock}
      tone="red"
      title={t('account.suspended.title')}
      description={t('account.suspended.body')}
    >
      {supportPhone && (
        <Button asChild block>
          <a href={`tel:${supportPhone}`}>
            <Phone aria-hidden />
            {t('account.suspended.call')}
          </a>
        </Button>
      )}
      <Button variant="ghost" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('account.suspended.back')}
      </Button>
    </StatusPage>
  )
}
