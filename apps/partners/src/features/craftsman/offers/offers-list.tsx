import { balanceQuery, claimService, craftingQuery, craftJobQuery, craftJobsQuery, type CraftOffer, CRAFTING_KEY } from '@laffa/api'
import { AppError, formatPrice, joinOr, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus, RefreshCw, Wrench } from 'lucide-react'
import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { readNow } from '../../dashboard/read-now'
import { useChange } from '../../dashboard/use-change'
import { useCraftShift } from '../shift/shift'
import { isRenewing, useSubscriptionText } from '../subscription-text'
import { OfferCard } from './offer-card'

/** The requests that the craftsman may take, or why there are none. */
export function OffersList() {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const now = useNow()
  const { words } = useWhen()
  const textOf = useSubscriptionText()
  const { userId, crafting, offers } = useCraftShift()
  const { data: balance } = useQuery({ ...balanceQuery(client, userId), enabled: crafting.state === 'expired' })
  /** The offer that the question is about, as it was when they pressed. */
  const [asked, setAsked] = useState<CraftOffer | null>(null)
  const claim = useChange(CRAFTING_KEY, (id: string) => claimService(client, id), { quiet: true })
  const asking = offers?.find(({ requestId }) => requestId === asked?.requestId)
  const findMine = (id: string) => queryClient.getQueryData(craftJobsQuery(client, userId).queryKey)?.find((job) => job.id === id)

  /** The request is with the craftsman, whatever the lists say so far. */
  function finish(id: string) {
    setAsked(null)
    const mine = findMine(id)
    if (mine) toast.success(t('craftsman.offers.accepted', { number: `#${mine.number}` }))
    void navigate({ to: '/craftsman/requests/$requestId', params: { requestId: id }, search: { tab: 'mine' } })
  }
  const take = (id: string) =>
    claim.mutate(id, {
      onSuccess: () => finish(id),
      onError(error) {
        // Only the answer may have got lost. The list was read again, and may know.
        if (findMine(id)) return finish(id)
        const code = error instanceof AppError ? error.code : 'unknown'
        toast.error(t(`errors.${code}`))
        // Everything else is an answer, so there is nothing left to ask.
        if (code !== 'network') setAsked(null)
      },
    })

  // The offer left while the craftsman still thinks, or while the answer to their press was on its way.
  const isGone = asked !== null && !claim.isPending && offers !== undefined && !asking
  const isReady = crafting.state === 'ready'
  const settle = useEffectEvent(async (offer: CraftOffer) => {
    setAsked(null)
    // The page shows why nothing can be taken any more.
    if (!isReady) return
    // The offers and the jobs are read apart, so the lists may not agree yet. The request itself knows.
    const [job, state, jobs] = await Promise.all([
      readNow(queryClient, craftJobQuery(client, offer.requestId, userId)),
      readNow(queryClient, craftingQuery(client)),
      readNow(queryClient, craftJobsQuery(client, userId)),
    ]).catch(() => [])
    if (job) return finish(offer.requestId)
    if (job !== null || !state || !jobs) return
    // One of their own, at the same time, hides it. Nobody took it.
    const isHidden = offer.timing === 'now' ? !state.hasNowRoom : jobs.some(({ on, period }) => on === offer.on && period === offer.period)
    if (!isHidden) toast.error(t('errors.request_taken'))
  })
  useEffect(() => {
    if (isGone) void settle(asked)
  }, [isGone, asked])

  if (crafting.state === 'off') return null
  if (isRenewing(crafting.subscription, balance, now)) {
    return (
      <div className="py-8 lg:col-span-full">
        <EmptyState icon={RefreshCw} title={t('craftsman.subscription.renewing')} description={t('craftsman.subscription.renewingHint')} />
      </div>
    )
  }
  if (crafting.state === 'expired') {
    const { priceCents, renews } = crafting.subscription
    // Money alone does not start it again once they turned the renewal off.
    const needsMoney = renews && priceCents !== null
    return (
      <div className="py-8 lg:col-span-full">
        <EmptyState
          icon={RefreshCw}
          title={t('craftsman.offers.expired')}
          description={needsMoney ? t('craftsman.offers.expiredHint', { price: formatPrice(priceCents, locale) }) : textOf(crafting.subscription, now).text}
          action={
            <Button asChild>
              {needsMoney ? (
                <Link to="/craftsman/wallet/add">
                  <Plus aria-hidden />
                  {t('wallet.topup')}
                </Link>
              ) : (
                <Link to="/craftsman/wallet">{t('craftsman.subscription.renewal')}</Link>
              )}
            </Button>
          }
        />
      </div>
    )
  }
  if (!offers) return <Loading />
  function askText(offer: CraftOffer) {
    const zone = nameIn(locale, offer.zone)
    return offer.timing === 'now' ? t('craftsman.offers.askBodyNow', { zone }) : t('craftsman.offers.askBody', { zone, when: words(offer, now) })
  }
  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      {!crafting.hasNowRoom && <Notice tone="info">{t('craftsman.offers.onlyScheduled')}</Notice>}
      {offers.length === 0 ? (
        <div className="py-8">
          <EmptyState
            icon={Wrench}
            title={t('craftsman.offers.empty')}
            description={t('craftsman.offers.emptyHint', {
              center: nameIn(locale, crafting.center), trades: joinOr(locale, crafting.trades.map((trade) => nameIn(locale, trade))),
            })}
          />
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
          {offers.map((offer) => (
            <li key={offer.requestId}>
              <OfferCard
                offer={offer}
                trade={crafting.trades.find(({ id }) => id === offer.tradeId)}
                now={now}
                onAccept={() => setAsked(offer)}
              />
            </li>
          ))}
        </ul>
      )}
      {asking && (
        <ConfirmSheet
          open
          onOpenChange={() => setAsked(null)}
          title={t('craftsman.offers.askTitle')}
          hint={askText(asking)}
          confirmLabel={t('craftsman.offers.askConfirm')}
          cancelLabel={t('common.back')}
          pending={claim.isPending}
          onConfirm={() => take(asking.requestId)}
        >
          <p className="text-hint text-muted-foreground">{t('craftsman.offers.askWarning')}</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
