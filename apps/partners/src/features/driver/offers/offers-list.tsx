import { claimOrder, type DriverOffer, driverOrderQuery, driverOrdersQuery, DRIVING_KEY } from '@laffa/api'
import { AppError, formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { toast } from '@laffa/ui/components/toaster'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Bike, type LucideIcon, PackageCheck, Wallet } from 'lucide-react'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { readNow } from '../../dashboard/read-now'
import { useChange } from '../../dashboard/use-change'
import { useShift } from '../shift/shift'
import { OfferCard } from './offer-card'

const Nothing = (props: { icon: LucideIcon; title: string; description: string; action?: ReactNode }) => (
  <div className="py-8 lg:col-span-full">
    <EmptyState {...props} />
  </div>
)

/** The orders that the driver may take, or why there are none. */
export function OffersList() {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const now = useNow()
  const { userId, driving, offers } = useShift()
  const [askingId, setAskingId] = useState<string | null>(null)
  const claim = useChange(DRIVING_KEY, (id: string) => claimOrder(client, id), { quiet: true })
  const asking = offers?.find(({ orderId }) => orderId === askingId)

  /** The order is with the driver, whatever the lists say so far. */
  function finish(id: string) {
    setAskingId(null)
    const mine = queryClient.getQueryData(driverOrdersQuery(client, userId).queryKey)?.find((order) => order.id === id)
    if (mine) toast.success(t('driver.offers.accepted', { number: `#${mine.number}` }))
    void navigate({ to: '/driver/orders/$orderId', params: { orderId: id }, search: { tab: 'mine' } })
  }
  const take = (id: string) =>
    claim.mutate(id, {
      onSuccess: () => finish(id),
      onError(error) {
        // Only the answer may have got lost. The list was read again, and may know.
        if (queryClient.getQueryData(driverOrdersQuery(client, userId).queryKey)?.some((order) => order.id === id)) return finish(id)
        const code = error instanceof AppError ? error.code : 'unknown'
        toast.error(t(`errors.${code}`))
        // Everything else is an answer, so there is nothing left to ask.
        if (code !== 'network') setAskingId(null)
      },
    })

  // The offer left while the driver still thinks, or while the answer to their press was on its way.
  const isGone = askingId !== null && !claim.isPending && offers !== undefined && !asking
  const isReady = driving.state === 'ready'
  const settle = useEffectEvent(async (id: string) => {
    setAskingId(null)
    // The page shows why nothing can be taken any more.
    if (!isReady) return
    // The offers and the orders are read apart, so the lists may not agree yet. The order itself knows.
    const order = await readNow(queryClient, driverOrderQuery(client, id, userId)).catch(() => undefined)
    if (order) finish(id)
    else if (order === null) toast.error(t('errors.order_taken'))
  })
  useEffect(() => {
    if (isGone && askingId) void settle(askingId)
  }, [isGone, askingId])

  if (driving.state === 'off') return null
  if (driving.state === 'full') return <Nothing icon={PackageCheck} title={t('driver.offers.full')} description={t('driver.offers.fullHint')} />
  if (driving.state === 'low_balance') {
    const fee = formatPrice(driving.feeCents, locale)
    return (
      <Nothing
        icon={Wallet}
        title={t('driver.offers.lowBalance')}
        description={t('driver.offers.lowBalanceHint', { fee })}
        action={
          <Button asChild>
            <Link to="/driver/wallet/add">{t('wallet.topup')}</Link>
          </Button>
        }
      />
    )
  }
  if (!offers) return <Loading />
  if (offers.length === 0) {
    return <Nothing icon={Bike} title={t('driver.offers.empty')} description={t('driver.offers.emptyHint', { center: nameIn(locale, driving.center) })} />
  }
  function askText({ payCents, collectCents, laffaCents }: DriverOffer) {
    const [pay, collect, add] = [payCents, collectCents, laffaCents].map((cents) => formatPrice(cents, locale))
    if (collectCents === 0) return t('driver.offers.askBodyFree', { pay, add })
    const body = t('driver.offers.askBody', { pay, collect })
    return laffaCents > 0 ? `${body} ${t('driver.offers.laffaAdds', { amount: add })}` : body
  }
  return (
    <>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {offers.map((offer) => (
          <li key={offer.orderId}>
            <OfferCard offer={offer} now={now} onAccept={() => setAskingId(offer.orderId)} />
          </li>
        ))}
      </ul>
      {asking && (
        <ConfirmSheet
          open
          onOpenChange={() => setAskingId(null)}
          title={t('driver.offers.askTitle')}
          hint={askText(asking)}
          confirmLabel={t('driver.offers.askConfirm')}
          cancelLabel={t('common.back')}
          pending={claim.isPending}
          onConfirm={() => take(asking.orderId)}
        >
          <p className="text-hint text-muted-foreground">{t('driver.offers.askWarning')}</p>
        </ConfirmSheet>
      )}
    </>
  )
}
