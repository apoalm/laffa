import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { ConnectionProblem } from '@laffa/web-core/components/connection-problem'
import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { NotificationBell } from '@laffa/web-core/notifications/bell'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { accountRedirect } from '../features/account/account-access'
import { CustomerCard } from '../features/account/customer-card'
import { GuestCard } from '../features/account/guest-card'
import { LanguageRow } from '@laffa/web-core/components/language-row'
import { AddressesRow, AddressesSection } from '../features/account/my-addresses'
import { PushRow } from '../features/account/push-row'
import { TownRow } from '../features/account/town-row'
import { ShopShell, TitleBar } from '../features/shell/shop-shell'
import { WalletRow } from '../features/wallet/wallet-page'
import { pageTitle } from '../lib/head'

export const Route = createFileRoute('/account/')({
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
    <ShopShell header={<TitleBar title={t('account.title')} end={<span className="lg:hidden"><NotificationBell place="below" /></span>} />} className="grid grid-cols-1 content-start gap-6 lg:grid-cols-[24rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        {profile ? <CustomerCard profile={profile} /> : <GuestCard />}
        <Card className="divide-y divide-sand-200 p-0">
          {profile && <WalletRow userId={profile.id} />}
          {profile && <AddressesRow userId={profile.id} className="lg:hidden" />}
          <TownRow />
          <LanguageRow />
          {profile && <PushRow />}
        </Card>
        {profile && (
          <Button variant="secondary" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
            {t('account.signOut')}
          </Button>
        )}
      </div>
      {profile && <AddressesSection userId={profile.id} className="max-lg:hidden" />}
    </ShopShell>
  )
}
