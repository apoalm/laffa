import { balanceQuery } from '@laffa/api'
import { formatPrice, type SessionProfile } from '@laffa/shared'
import { BalanceCard } from '@laffa/web-core/components/balance-card'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { WalletEntries } from '@laffa/web-core/components/wallet-entries'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { ClientOnly, Link } from '@tanstack/react-router'
import { ChevronRight, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { SettingsRow } from '@laffa/web-core/components/settings-row'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { RewardsCard } from './rewards-card'

const useBalance = (userId: string) => useQuery(balanceQuery(useSupabase(), userId))

function Cents({ userId }: { userId: string }) {
  const locale = useLocale()
  const { data } = useBalance(userId)
  return data !== undefined && <span className="text-small font-extrabold">{formatPrice(data, locale)}</span>
}

/** On the account page. */
export function WalletRow({ userId }: { userId: string }) {
  const { t } = useTranslation()
  return (
    <Link to="/account/wallet" className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <SettingsRow icon={Wallet} label={t('account.wallet')}>
        <ClientOnly>
          <Cents userId={userId} />
        </ClientOnly>
        <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
      </SettingsRow>
    </Link>
  )
}

function Balance({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const { data, error, isFetching, refetch } = useBalance(userId)
  if (data !== undefined) return <BalanceCard cents={data} hint={t('wallet.hint')} />
  return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading rows={1} />
}

/** What Laffa gave, and where it went. Customers send no money in, and take none out. */
export function WalletPage({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  return (
    <ShopShell
      header={<TitleBar hasBack title={t('account.wallet')} />}
      hasNav={false}
      hasCart={false}
      className="grid grid-cols-1 content-start gap-3 lg:grid-cols-[24rem_minmax(0,1fr)] lg:items-start lg:gap-6"
    >
      <div className="flex flex-col gap-3 lg:gap-6">
        <Balance userId={profile.id} />
        <RewardsCard profile={profile} />
      </div>
      <WalletEntries profileId={profile.id} emptyHint={t('wallet.emptyHint')} />
    </ShopShell>
  )
}
