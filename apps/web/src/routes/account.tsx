import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { LanguageButton } from '@laffa/web-core/components/language-button'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { accountRedirect } from '../features/account/account-access'
import { CustomerCard } from '../features/account/customer-card'
import { GuestCard } from '../features/account/guest-card'
import { LanguageRow } from '../features/account/language-row'
import { TownRow } from '../features/account/town-row'
import { ShopShell, TitleBar } from '../features/shell/shop-shell'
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
    <ShopShell header={<TitleBar title={t('account.title')} end={<span className="lg:hidden"><LanguageButton /></span>} />} className="flex flex-col gap-3 lg:mx-0 lg:max-w-120">
      {profile ? <CustomerCard profile={profile} /> : <GuestCard />}
      <Card className="divide-y divide-sand-200 p-0">
        <TownRow />
        <LanguageRow />
      </Card>
      {profile && (
        <Button variant="secondary" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
          {t('account.signOut')}
        </Button>
      )}
    </ShopShell>
  )
}
