import { type Address, cancelPrescription, MY_ORDERS_KEY, type MyPrescription, statusOf } from '@laffa/api'
import { formatClock, formatPrice, opensText } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ChoiceCards } from '@laffa/ui/components/choice-cards'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { Notice } from '@laffa/ui/components/notice'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Ban, Banknote, Clock, FileText, Plus, X } from 'lucide-react'
import { type ReactNode, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { OwnText } from '../../components/own-text'
import { Problem } from '../../components/problem'
import { cartStoreName } from '../../lib/names'
import { AddressLines } from '../address/address-list'
import { useAddressText } from '../address/address-text'
import { useAddresses } from '../address/use-addresses'
import { useTownShop } from '../browse/use-town-shop'
import { CartSummary } from '../cart/cart-summary'
import { CouponBox } from '../cart/coupon-box'
import { WalletSwitch } from '../cart/wallet-switch'
import { LiveBadge } from '../orders/live-badge'
import { StatusHead } from '../orders/order-head'
import { useLiveOrders } from '../orders/use-live-orders'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { PrescriptionTimeline, QuotedItems, SentCard } from './request-cards'
import { SendAgainLink } from './send-again'
import { useQuote } from './use-quote'

type ShellProps = { prescription: MyPrescription; isLive?: boolean; /** The end column of a wide screen. */ side: ReactNode; children: ReactNode }

function Shell({ prescription, isLive, side, children }: ShellProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <ShopShell
      header={
        <TitleBar
          hasBack
          backTo="/orders"
          title={
            <>
              {t('order.title')}{' '}
              <bdi dir="ltr" className="text-body font-extrabold">
                {`#${prescription.number}`}
              </bdi>
            </>
          }
          subtitle={cartStoreName(locale, prescription)}
          end={isLive && <LiveBadge />}
        />
      }
      hasNav={false}
      hasCart={false}
      className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6"
    >
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">{children}</div>
      <div className="contents lg:sticky lg:top-6 lg:flex lg:flex-col lg:gap-3">{side}</div>
    </ShopShell>
  )
}

/** The pharmacy has it, and the customer may still take it back. */
function Reviewing({ prescription }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [isAsking, setIsAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => cancelPrescription(client, prescription.id),
    // Also after a failure: the pharmacy may have been faster. The question stays until the page shows what became of it.
    async onSettled() {
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      setIsAsking(false)
    },
  })
  return (
    <Shell
      prescription={prescription}
      isLive
      side={
        <BottomBar className="gap-0">
          <Button type="button" variant="ghost" block onClick={() => setIsAsking(true)} className="text-danger">
            <X aria-hidden />
            {t('order.cancel')}
          </Button>
        </BottomBar>
      }
    >
      {cancel.isError && !cancel.isPending && <Problem error={cancel.error} />}
      <StatusHead tone="teal" icon={FileText} title={t('rx.follow.reviewing')} body={t('rx.follow.reviewingBody')} />
      <SentCard prescription={prescription} />
      <PrescriptionTimeline prescription={prescription} />
      <ConfirmDialog
        open={isAsking}
        onOpenChange={setIsAsking}
        icon={X}
        tone="red"
        title={t('order.cancelTitle')}
        confirmLabel={t('order.cancelYes')}
        onConfirm={() => cancel.mutate()}
        cancelLabel={t('order.cancelNo')}
        pending={cancel.isPending}
      >
        {t('rx.follow.cancelBody')}
      </ConfirmDialog>
    </Shell>
  )
}

type PickAddressProps = { addresses: readonly Address[]; centerId: number | undefined; value: string | null; onChange(id: string): void }

/** The address of the request is gone, or its area is another one now. Nothing goes to another place in silence. */
function PickAddress({ addresses, centerId, value, onChange }: PickAddressProps) {
  const { t } = useTranslation()
  const { labelOf } = useAddressText()
  const titleId = useId()
  const isUsable = ({ zone }: Address) => zone !== null && zone.centerId === centerId
  return (
    <Card className="flex flex-col gap-3">
      <h2 id={titleId} className="text-title font-extrabold">
        {t('address.deliverTo')}
      </h2>
      <Notice tone="error">{t('rx.follow.pickAddress')}</Notice>
      <ChoiceCards
        labelledBy={titleId}
        value={value}
        onChange={onChange}
        options={addresses.map((one) => ({
          value: one.id,
          label: labelOf(one.label),
          disabled: !isUsable(one),
          children: <AddressLines address={one} isClosed={!isUsable(one)} />,
        }))}
      />
      <Button asChild variant="outline" block>
        <Link to="/account/addresses/$addressId" params={{ addressId: 'new' }}>
          <Plus aria-hidden />
          {t('address.new')}
        </Link>
      </Button>
    </Card>
  )
}

/** The pharmacy says what it costs, and the customer decides. */
function Quoted({ prescription, userId }: { prescription: MyPrescription; userId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { zoneOf } = useAddressText()
  const { stores } = useTownShop()
  const addresses = useAddresses(userId)
  const [picked, setPicked] = useState<string | null>(null)
  /** The quote that they were asked about. */
  const [asked, setAsked] = useState<string | null>(null)
  // Nobody turns down what they did not see: the pharmacy corrected it during the question.
  const isOldQuestion = asked !== null && asked !== prescription.quotedAt
  // Its delivery was priced for this area.
  const own = addresses.data?.find(({ id, zone }) => id === prescription.addressId && zone?.id === prescription.zoneId)
  const address = own ?? addresses.data?.find(({ id, zone }) => id === picked && zone !== null)
  const quote = useQuote(prescription, address?.id ?? null)
  const { price, summed, problem, isOver } = quote

  if (isOver) return <Ended prescription={{ ...prescription, status: 'expired', closedAt: prescription.expiresAt }} />
  const isClosed = price !== undefined && price.state !== 'open'
  const store = stores?.find(({ id }) => id === prescription.storeId)
  const opens = store && opensText(t, statusOf(store, now), now, locale)
  const mustPick = addresses.data !== undefined && !own
  const isWaiting = addresses.isPending || (address !== undefined && quote.isLoading)
  return (
    <Shell
      prescription={prescription}
      isLive
      side={
        <>
          {addresses.isError && !addresses.data && (
            <LoadFailed error={addresses.error} isRetrying={addresses.isFetching} onRetry={() => void addresses.refetch()} />
          )}
          {mustPick && <PickAddress addresses={addresses.data} centerId={prescription.store?.centerId} value={address?.id ?? null} onChange={setPicked} />}
          <CouponBox laffa={price ?? null} isLoading={quote.isLoading} isGuest={false} couponCode={quote.couponCode} onChange={quote.setCouponCode} />
          {price && <WalletSwitch quote={price} isOn={quote.usesWallet} onChange={quote.setUsesWallet} />}
          {address && (
            <Card>
              <h2 className="mb-1 text-title font-extrabold">{t('cart.summary')}</h2>
              <CartSummary state={summed} zone={zoneOf(address) ?? null} />
            </Card>
          )}
          <BottomBar className="max-lg:order-2">
            {(problem || isOldQuestion) && <Problem error={null} text={t(`errors.${isOldQuestion ? 'quote_changed' : (problem ?? 'unknown')}`)} />}
            {isClosed && <Notice tone="error">{opens ? t('rx.follow.closed', { time: opens }) : t('errors.store_closed')}</Notice>}
            <Button
              type="button"
              block
              loading={quote.isAccepting || isWaiting}
              disabled={!isWaiting && (!price || quote.isOld || isClosed || quote.isDeclining)}
              onClick={() => {
                setAsked(null)
                quote.accept()
              }}
            >
              {price ? t('rx.follow.accept', { price: formatPrice(summed.dueCents, locale) }) : t(isWaiting ? 'common.loading' : 'rx.follow.quote')}
            </Button>
            <Button type="button" variant="outline" block disabled={quote.isAccepting} loading={quote.isDeclining} onClick={() => setAsked(prescription.quotedAt)}>
              {t('rx.follow.decline')}
            </Button>
          </BottomBar>
        </>
      }
    >
      <StatusHead
        tone="teal"
        icon={Banknote}
        title={t('rx.follow.quote')}
        body={t('rx.follow.quoteBody', { time: formatClock(prescription.expiresAt ?? '', locale), count: prescription.prepMinutes ?? 0 })}
      />
      <QuotedItems prescription={prescription} />
      <div className="max-lg:order-1">
        <SentCard prescription={prescription} />
      </div>
      <ConfirmDialog
        open={asked !== null && !isOldQuestion}
        onOpenChange={(open) => !open && setAsked(null)}
        icon={Ban}
        tone="red"
        title={t('rx.follow.declineTitle')}
        confirmLabel={t('rx.follow.declineYes')}
        onConfirm={() => {
          quote.decline()
          setAsked(null)
        }}
        cancelLabel={t('common.back')}
      >
        {t('rx.follow.declineBody')}
      </ConfirmDialog>
    </Shell>
  )
}

/** It is over, and nothing is paid. The photos may go on to another try. */
function Ended({ prescription }: { prescription: MyPrescription }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { status, reason, closedAt, createdAt } = prescription
  const time = formatClock(closedAt ?? createdAt, locale)
  const heads = {
    expired: <StatusHead tone="sand" icon={Clock} title={t('rx.follow.expired')} body={t('rx.follow.expiredBody', { time })} />,
    declined: <StatusHead tone="sand" icon={Ban} title={t('rx.follow.declined')} body={t('rx.follow.declinedBody')} />,
    rejected: <StatusHead tone="red" icon={X} title={t('rx.follow.rejected')} body={null} />,
    cancelled: <StatusHead tone="sand" icon={Ban} title={t('order.head.cancelled')} body={t('order.head.cancelledByMe', { time })} />,
  }
  return (
    <Shell
      prescription={prescription}
      side={
        <BottomBar className="gap-1">
          <SendAgainLink prescription={prescription} isElsewhere={status === 'declined' || status === 'rejected'} block />
          <Button asChild variant="ghost" block>
            <Link to="/">{t('common.home')}</Link>
          </Button>
        </BottomBar>
      }
    >
      {status in heads && heads[status as keyof typeof heads]}
      {status === 'rejected' && reason && (
        <Card>
          <h3 className="text-small font-normal text-muted-foreground">{t('rx.follow.reason')}</h3>
          <OwnText lines="all" className="font-extrabold">
            {locale === 'ar' ? `«${reason}»` : `“${reason}”`}
          </OwnText>
        </Card>
      )}
      {status === 'declined' && <QuotedItems prescription={prescription} />}
      <SentCard prescription={prescription} />
      <PrescriptionTimeline prescription={prescription} />
    </Shell>
  )
}

/** A prescription until it is an order. The page of the order takes its place under the same link. */
export function FollowPage({ prescription, userId }: { prescription: MyPrescription; userId: string }) {
  const { status } = prescription
  // An accepted one is an order: the next answer has it.
  useLiveOrders(userId, status === 'pending' || status === 'quoted' || status === 'accepted')
  if (status === 'pending') return <Reviewing prescription={prescription} />
  if (status === 'quoted') return <Quoted prescription={prescription} userId={userId} />
  return <Ended prescription={prescription} />
}
