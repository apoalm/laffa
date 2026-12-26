import { categoriesQuery, type Offer, offersQuery, offerState, productsQuery } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { BadgePercent, type LucideIcon, Plus, ReceiptText, Store, Tag, UtensilsCrossed } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { Split } from '../../dashboard/split'
import { lastDay, OFFER_LOOKS, offerName, stateText } from '../../offers/offer-text'
import { useMyStore } from '../shell/my-store'

const ICONS: Record<Offer['target'], LucideIcon> = { product: UtensilsCrossed, category: Tag, store: Store, order: ReceiptText }

/** Finds the name of the item or the category of an offer. */
export function useTargetName() {
  const client = useSupabase()
  const store = useMyStore()
  const { data: categories = [] } = useQuery(categoriesQuery(client, store.id))
  const { data: products = [] } = useQuery(productsQuery(client, store.id))
  return (offer: Pick<Offer, 'product_id' | 'category_id'>) =>
    products.find(({ id }) => id === offer.product_id)?.name ?? categories.find(({ id }) => id === offer.category_id)?.name
}

function OfferRow({ offer, name, now }: { offer: Offer; name: string; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const state = offerState(offer, now)
  const Icon = ICONS[offer.target]
  return (
    <li>
      <Link
        to="/merchant/offers/$offerId"
        params={{ offerId: offer.id }}
        className="flex items-center gap-3 rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <span
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-xl',
            state === 'running' ? 'bg-yellow-100 text-yellow-700' : 'bg-sand-200 text-sand-600',
          )}
        >
          <Icon aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-6 font-extrabold wrap-anywhere">{name}</span>{' '}
          <span className="block text-hint text-muted-foreground">
            {t(state === 'ended' ? 'merchant.offers.endedOn' : 'merchant.offers.until', { date: lastDay(offer, locale) })}
          </span>
        </span>{' '}
        <Badge variant={OFFER_LOOKS[state]}>{stateText(t, locale, state, offer)}</Badge>
      </Link>
    </li>
  )
}

/** The offers of the store. `detail` is the one that is open, if any. */
export function OffersPage({ detail }: { detail: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const store = useMyStore()
  const offers = useQuery(offersQuery(useSupabase(), store.id))
  const targetName = useTargetName()
  const now = useNow()
  const add = () => void navigate({ to: '/merchant/offers/$offerId', params: { offerId: 'new' } })
  const isEmpty = offers.data?.length === 0
  return (
    <Split
      title={t('merchant.nav.offers')}
      action={
        isWide && (
          <Button variant="secondary" onClick={add}>
            <Plus aria-hidden />
            {t('merchant.offers.add')}
          </Button>
        )
      }
      headerAction={
        <Button variant="secondary" size="icon-sm" aria-label={t('merchant.offers.add')} onClick={add}>
          <Plus aria-hidden />
        </Button>
      }
      list={
        !offers.data ? (
          offers.isError ? (
            <LoadFailed error={offers.error} isRetrying={offers.isFetching} onRetry={() => void offers.refetch()} />
          ) : (
            <Loading />
          )
        ) : isEmpty ? (
          <div className="py-8">
            <EmptyState icon={BadgePercent} title={t('merchant.offers.empty')} description={t('merchant.offers.emptyHint')} />
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {offers.data.map((offer) => (
              <OfferRow key={offer.id} offer={offer} name={offerName(t, locale, offer, targetName(offer))} now={now} />
            ))}
          </ul>
        )
      }
      detail={isWide && !offers.data ? null : detail}
      empty={offers.data && !isEmpty ? t('merchant.offers.pick') : undefined}
    />
  )
}
