import { ADMIN_OFFERS_KEY, type AdminOffer, adminOffersQuery, offerState, type OfferState, stopOffer } from '@laffa/api'
import { AppError, formatDate, joinList, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Store } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { ListItem } from '../../dashboard/list-item'
import { Split } from '../../dashboard/split'
import { useChange } from '../../dashboard/use-change'
import { lastDay, OFFER_LOOKS, offerName, offerWhen, stateText } from '../../offers/offer-text'

export const OFFER_TABS = ['running', 'scheduled', 'stopped', 'ended'] as const
export type OfferTab = (typeof OFFER_TABS)[number]

/** What a merchant turned off themselves is over as well, as far as an admin is concerned. */
const tabOf = (state: OfferState): OfferTab => (state === 'off' ? 'ended' : state)

function OfferRow({ offer, tab, now }: { offer: AdminOffer; tab: OfferTab; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const state = offerState(offer, now)
  return (
    <li>
      <Link
        to="/admin/offers/$offerId"
        params={{ offerId: offer.id }}
        search={{ tab }}
        className="flex items-center gap-3 rounded-xl border-2 border-transparent bg-card p-3 shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-navy-800"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
          <Store aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-6 font-extrabold wrap-anywhere">
            <bdi>{offer.storeName}</bdi>
          </span>{' '}
          <span className="block text-hint text-muted-foreground wrap-anywhere">{offerName(t, locale, offer, offer.targetName)}</span>
        </span>{' '}
        <Badge variant={OFFER_LOOKS[state]}>{stateText(t, locale, state, offer)}</Badge>
      </Link>
    </li>
  )
}

/** The offers of every store. They need no approval, and an admin can stop any of them. */
export function OffersPage({ tab, detail }: { tab: OfferTab; detail: ReactNode }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const now = useNow()
  const offers = useQuery(adminOffersQuery(useSupabase()))
  const shown = offers.data?.filter((offer) => tabOf(offerState(offer, now)) === tab)
  return (
    <Split
      title={t('admin.nav.offers')}
      onBack={() => void navigate({ to: '/admin/more' })}
      toolbar={
        <ChoiceRow
          look="chips"
          label={t('admin.nav.offers')}
          value={tab}
          options={OFFER_TABS.map((value) => ({ value, label: t(`admin.offers.tabs.${value}`) }))}
          onChange={(next) => void navigate({ to: '/admin/offers', search: { tab: next }, replace: true })}
          className="shrink-0 max-lg:-mx-5 max-lg:px-5"
        />
      }
      list={
        !shown ? (
          offers.isError ? (
            <LoadFailed error={offers.error} isRetrying={offers.isFetching} onRetry={() => void offers.refetch()} />
          ) : (
            <Loading />
          )
        ) : shown.length === 0 ? (
          <p className="py-8 text-center text-muted-foreground">{t('admin.offers.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((offer) => (
              <OfferRow key={offer.id} offer={offer} tab={tab} now={now} />
            ))}
          </ul>
        )
      }
      detail={isWide && !shown ? null : detail}
      empty={shown?.length ? t('admin.offers.pick') : undefined}
    />
  )
}

function OfferPanel({ offer, onClose }: { offer: AdminOffer; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const navigate = useNavigate()
  const [isAsking, setIsAsking] = useState(false)
  const now = useNow()
  const state = offerState(offer, now)
  const isStopped = state === 'stopped'
  const name = offerName(t, locale, offer, offer.targetName)
  const change = useChange(ADMIN_OFFERS_KEY, (stop: boolean) => stopOffer(client, offer.id, stop), { quiet: true })
  const { error } = change
  const errorText = error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined
  const run = (stop: boolean) =>
    change.mutate(stop, {
      onSuccess() {
        setIsAsking(false)
        toast.success(t(stop ? 'admin.offers.stopped' : 'admin.offers.restored'))
        // It is in another tab now.
        const tab = tabOf(offerState({ ...offer, stopped_at: stop ? 'now' : null }, now))
        void navigate({ to: '/admin/offers/$offerId', params: { offerId: offer.id }, search: { tab }, replace: true })
      },
      // The sheet itself says what went wrong with a stop.
      onError(failure) {
        if (!stop) toast.error(t(`errors.${failure instanceof AppError ? failure.code : 'unknown'}`))
      },
    })
  return (
    <Detail
      title={name}
      badge={<Badge variant={OFFER_LOOKS[state]}>{stateText(t, locale, state, offer)}</Badge>}
      footer={
        isStopped ? (
          <Button block loading={change.isPending} onClick={() => run(false)}>
            {t('admin.offers.restore')}
          </Button>
        ) : (
          <Button
            variant="outline"
            block
            onClick={() => {
              change.reset()
              setIsAsking(true)
            }}
            className="text-danger"
          >
            {t('admin.offers.stop')}
          </Button>
        )
      }
      onClose={onClose}
    >
      <Facts
        facts={[
          [t('admin.offers.store'), <bdi key="store">{joinList(locale, [offer.storeName, offer.center && nameIn(locale, offer.center)].filter((part) => part !== null))}</bdi>],
          [t('admin.offers.discount'), name],
          [t('merchant.offers.from'), formatDate(offer.starts_at, locale)],
          [t('merchant.offers.to'), lastDay(offer, locale)],
          [t('admin.offers.when'), offerWhen(t, locale, offer)],
        ]}
      />
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('admin.offers.stopTitle')}
        hint={t('admin.offers.stopBody')}
        confirmLabel={t('admin.offers.stop')}
        cancelLabel={t('common.back')}
        danger
        pending={change.isPending}
        error={errorText}
        onConfirm={() => run(true)}
      />
    </Detail>
  )
}

export function AdminOfferDetail({ id, tab }: { id: string; tab: OfferTab }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const close = () => void navigate({ to: '/admin/offers', search: { tab } })
  return (
    <ListItem id={id} query={adminOffersQuery(useSupabase())} pick={t('admin.offers.pick')} onClose={close}>
      {(offer) => offer && <OfferPanel offer={offer} onClose={close} />}
    </ListItem>
  )
}
