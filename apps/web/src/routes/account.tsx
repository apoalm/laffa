import { Button } from '@laffa/ui/components/button'
import { PageHeader } from '@laffa/ui/components/page-header'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { Page } from '@laffa/web-core/components/page'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { accountRedirect } from '../features/account/account-access'
import { CustomerCard } from '../features/account/customer-card'
import { GuestCard } from '../features/account/guest-card'
import { LanguageRow } from '../features/account/language-row'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/account')({
  beforeLoad: ({ context }) => {
    const target = accountRedirect(context.bootstrap.profile)
    if (target) throw target
  },
  head: ({ match }) => pageTitle(match.context.bootstrap.locale, (t) => t('account.title')),
  component: AccountPage,
})

function AccountPage() {
  const { t } = useTranslation()
  const bootstrap = Route.useRouteContext({ select: (context) => context.bootstrap })
  const signOut = useSignOut()
  if (isAccountUnknown(bootstrap)) return <ConnectionProblem />
  const { profile } = bootstrap
  return (
    <Page>
      <PageHeader title={t('account.title')} backLabel={t('common.back')} end={<LanguageButton />} />
      {profile ? <CustomerCard profile={profile} /> : <GuestCard />}
      <LanguageRow />
      {profile && (
        <Button variant="secondary" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
          {t('account.signOut')}
        </Button>
      )}
    </Page>
  )
}
