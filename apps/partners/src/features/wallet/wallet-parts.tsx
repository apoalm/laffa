import { balanceQuery, myTopupsQuery, WALLET_KEY } from '@laffa/api'
import { formatDateTime, formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Notice } from '@laffa/ui/components/notice'
import { BalanceCard } from '@laffa/web-core/components/balance-card'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { WalletEntries } from '@laffa/web-core/components/wallet-entries'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Headset, Plus } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

/** The transfers that an admin has not answered, and the last one if the answer was no. */
function Topups({ profileId }: { profileId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const queryClient = useQueryClient()
  const { data, error, isFetching, refetch } = useQuery(myTopupsQuery(useSupabase(), profileId))
  const waiting = data?.filter(({ status }) => status === 'pending').length ?? 0
  const lastWaiting = useRef(waiting)
  // An admin answered while the page is open. The money may be there, or it would look lost.
  useEffect(() => {
    if (waiting < lastWaiting.current) void queryClient.invalidateQueries({ queryKey: WALLET_KEY })
    lastWaiting.current = waiting
  }, [waiting, queryClient])
  // Without a word, somebody would send a transfer again that already waits.
  if (!data) return error && <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />
  return data.map((topup) => {
    const amount = formatPrice(topup.cents, locale)
    if (topup.status === 'rejected') {
      return (
        <Notice key={topup.id} tone="error" title={t('wallet.rejected', { amount })}>
          <bdi>{topup.reason}</bdi>
        </Notice>
      )
    }
    return (
      <Card key={topup.id} className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{t('wallet.pending', { amount })}</p>
          <p className="text-hint text-muted-foreground">
            <bdi>{t(`wallet.method.${topup.method}`)}</bdi> · {formatDateTime(topup.at, locale)}
          </p>
        </div>
        <Badge variant="soon">{t('wallet.reviewing')}</Badge>
      </Card>
    )
  })
}

type WalletPartsProps = {
  profileId: string
  /** What the balance means for this partner. */
  hintFor(cents: number): string | undefined
  addTo: '/driver/wallet/add' | '/craftsman/wallet/add' | '/merchant/store/wallet/add'
  supportPhone: string | null
  /** Under the balance. */
  side?: ReactNode
  /** Above the entries. */
  children?: ReactNode
}

/** The wallet of a partner: the balance and what waits at the side of a wide screen, and what moved beside it. */
export function WalletParts({ profileId, hintFor, addTo, supportPhone, side, children }: WalletPartsProps) {
  const { t } = useTranslation()
  const { data: cents, error, isFetching, refetch } = useQuery(balanceQuery(useSupabase(), profileId))
  if (cents === undefined) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />
  return (
    <div className="flex flex-col gap-3 lg:grid lg:max-w-6xl lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        <BalanceCard
          cents={cents}
          hint={hintFor(cents)}
          action={
            <Button asChild block>
              <Link to={addTo}>
                <Plus aria-hidden />
                {t('wallet.topup')}
              </Link>
            </Button>
          }
        />
        {side}
        <Topups profileId={profileId} />
        {cents > 0 && supportPhone && (
          <Button asChild variant="ghost" className="max-lg:order-last">
            <a href={`tel:${supportPhone}`}>
              <Headset aria-hidden />
              {t('wallet.payout')}
            </a>
          </Button>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3 lg:gap-5">
        {children}
        <WalletEntries profileId={profileId} emptyHint={t('wallet.emptyHint')} />
      </div>
    </div>
  )
}
