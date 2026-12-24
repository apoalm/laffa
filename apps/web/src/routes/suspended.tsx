import { getAccessDecision } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Lock, Phone } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useSignOut } from '../features/auth/use-sign-out'
import { StatusPage } from '../features/layout/status-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/suspended')({
  beforeLoad: ({ context }) => {
    // The account may have been restored since this page was opened.
    if (getAccessDecision('customer', context.bootstrap.profile) === 'ok') throw redirect({ to: '/account' })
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
