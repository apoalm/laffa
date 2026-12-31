import { cancelOrder, chatVersion, isOnItsWay, MY_ORDERS_KEY, type MyOrder, myOrderQuery, orderActionsQuery, WALLET_KEY } from '@laffa/api'
import { AppError, formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { type ChatState, useChat } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { toast } from '@laffa/ui/components/toaster'
import { Banknote, ClipboardList, Phone, Undo2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { Problem } from '../../components/problem'
import { cartStoreName } from '../../lib/names'
import { settleSent } from '../cart/sent-request'
import { ComplaintCard } from '../feedback/complaint-card'
import { ComplaintDialog, ComplaintPage } from '../feedback/complaint-page'
import { ReviewCard } from '../feedback/review-card'
import { useComplaint } from '../feedback/use-complaint'
import { useReview } from '../feedback/use-review'
import { ChatPage, type ChatView } from '../prescription/chat-page'
import { FollowPage } from '../prescription/follow-page'
import { ServicePage } from '../services/follow-page'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { LiveBadge } from './live-badge'
import { OrderActions } from './order-actions'
import { OrderDetails } from './order-details'
import { OrderHead } from './order-head'
import { OrderTimeline } from './order-timeline'
import { useLiveOrders } from './use-live-orders'

/** The number is there only while they have the order. */
function Courier({ driver }: { driver: NonNullable<MyOrder['driver']> }) {
  const { t } = useTranslation()
  return (
    <Card className="flex items-center gap-3 py-3">
      <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-navy-800 text-title font-extrabold text-white">
        {[...driver.name.trim()][0]}
      </span>
      <p className="min-w-0 flex-1 text-small text-muted-foreground">
        {t('order.courier')}
        <span className="block text-body font-extrabold text-foreground wrap-anywhere">
          <bdi>{driver.name}</bdi>
        </span>
      </p>
      {driver.phone && (
        <Button asChild size="icon" className="bg-teal-500 hover:bg-teal-600 active:bg-teal-600">
          <a href={`tel:${driver.phone}`} aria-label={t('order.callCourier')}>
            <Phone aria-hidden />
          </a>
        </Button>
      )}
    </Card>
  )
}

/** What to have ready, or what was paid. Nothing is paid for an order that did not arrive. */
function PayBox({ order }: { order: MyOrder }) {
  const { t } = useTranslation()
  const { cashCents } = order.payment
  const price = formatPrice(cashCents, useLocale())
  if (order.status === 'delivered') {
    return (
      <p className="flex items-center gap-3 rounded-xl bg-sand-200 p-4 text-option font-extrabold">
        <Banknote aria-hidden className="size-5 shrink-0 text-teal-700" />
        {cashCents === 0 ? t('order.paidNothing') : t('order.paid', { price })}
      </p>
    )
  }
  if (!isOnItsWay(order.status)) return null
  return (
    <div className="flex items-center gap-3 rounded-xl bg-navy-800 p-4 text-white">
      <Banknote aria-hidden className="size-5 shrink-0 text-yellow-300" />
      <div className="min-w-0">
        {cashCents === 0 ? (
          <p className="text-option font-extrabold">{t('order.payNothing')}</p>
        ) : (
          <>
            <p className="text-option font-extrabold">
              <Trans t={t} i18nKey="order.pay" values={{ price }} components={{ price: <span className="text-h3 text-yellow-300" /> }} />
            </p>
            <p className="text-hint">{t('order.payHint')}</p>
          </>
        )}
      </div>
    </div>
  )
}

/** What the customer has again. The coupon of an order that nobody took is used. */
function Returned({ order: { status, payment } }: { order: MyOrder }) {
  const { t } = useTranslation()
  if (status !== 'cancelled' && status !== 'rejected' && status !== 'failed') return null
  const hasWallet = payment.walletCents > 0
  const hasCoupon = payment.hasCoupon && status !== 'failed'
  if (!hasWallet && !hasCoupon) return null
  return (
    <p className="flex items-center gap-2 rounded-xl bg-teal-50 p-4 text-small font-extrabold text-teal-700">
      <Undo2 aria-hidden className="size-4 shrink-0" />
      {t(`order.returned.${hasWallet && hasCoupon ? 'both' : hasWallet ? 'wallet' : 'coupon'}`)}
    </p>
  )
}

type Reporting = {
  /** The form for a problem is open. */
  isReporting: boolean
  onCloseReport(): void
}
type Viewing = {
  /** Which half of a page with a chat a phone shows. Null until somebody chose. */
  view: ChatView | null
  onView(view: ChatView): void
}

function OrderView({ order, userId, chat, view, onView, isReporting, onCloseReport }: { order: MyOrder; userId: string; chat: ChatState; view: ChatView; onView(view: ChatView): void } & Reporting) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const isWide = useIsWide()
  const [isAsking, setIsAsking] = useState(false)
  /** Where the order was after a try to cancel it. What went wrong then is old news once it goes on. */
  const [foundStatus, setFoundStatus] = useState<MyOrder['status'] | null>(null)
  const isDelivered = order.status === 'delivered'
  const actions = useQuery({ ...orderActionsQuery(client, order.id), enabled: isDelivered })
  const canComplain = isDelivered && (actions.data?.canComplain ?? (actions.isError ? false : undefined))
  // Both stay here while the form for a problem is open or closed.
  const review = useReview(order.id)
  const complaint = useComplaint(order.id)
  // It was sent, or its time is over, or the link was opened too early.
  const mustClose = isReporting && canComplain === false
  useEffect(() => {
    if (!mustClose) return
    // Nobody writes for nothing without a word. After a report that was sent, nothing is written any more.
    if (complaint.isStarted) toast.error(t('errors.complaint_closed'))
    onCloseReport()
    // Only when it becomes true, whatever the function is by then: going back twice would leave the order.
  }, [mustClose])
  useLiveOrders(userId, isOnItsWay(order.status))
  const cancel = useMutation({
    mutationFn: () => cancelOrder(client, order.id),
    // Also after a failure: the store may have been faster. The question stays until the page shows what became of it.
    onSettled: async () => {
      void queryClient.invalidateQueries({ queryKey: WALLET_KEY })
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      const found = queryClient.getQueryData(myOrderQuery(client, order.id).queryKey)
      setFoundStatus(found?.kind === 'order' ? found.status : null)
      setIsAsking(false)
    },
  })
  useEffect(() => settleSent(userId, [order]), [userId, order])
  const hasChanged = cancel.error instanceof AppError && cancel.error.code === 'order_changed'
  const hasDriver = order.status === 'driver_assigned' || order.status === 'picked_up'
  const isFormOpen = isReporting && canComplain === true
  if (isFormOpen && !isWide) return <ComplaintPage complaint={complaint} onClose={onCloseReport} number={order.number} />
  const main = (
    <>
        {cancel.isError && !cancel.isPending && foundStatus === order.status && <Problem error={cancel.error} text={hasChanged ? t('order.errors.changed') : undefined} />}
        {!order.isFromPrescription && <OrderHead order={order} />}
        {order.status === 'rejected' && order.reason && (
          <Card>
            <h3 className="text-small font-normal text-muted-foreground">{t('order.reason')}</h3>
            <OwnText lines="all" className="font-extrabold">
              {locale === 'ar' ? `«${order.reason}»` : `“${order.reason}”`}
            </OwnText>
          </Card>
        )}
        <Returned order={order} />
        {hasDriver && order.driver && <Courier driver={order.driver} />}
        {isDelivered && actions.data?.canReview && <ReviewCard order={order} review={review} />}
        {order.complaints.map((one) => (
          <ComplaintCard key={one.id} complaint={one} />
        ))}
        <div className="max-lg:order-1">
          <OrderTimeline order={order} />
        </div>
    </>
  )
  const side = (
    <>
        <PayBox order={order} />
        <div className="max-lg:order-1">
          <OrderDetails order={order} />
        </div>
        <div className="contents max-lg:*:order-2">
          <OrderActions order={order} onCancel={() => setIsAsking(true)} canComplain={canComplain} isWide={isWide} />
        </div>
    </>
  )
  const questions = (
    <>
      <ConfirmDialog
        open={isAsking && (order.status === 'pending' || cancel.isPending)}
        onOpenChange={setIsAsking}
        icon={X}
        tone="red"
        title={t('order.cancelTitle')}
        confirmLabel={t('order.cancelYes')}
        onConfirm={() => cancel.mutate()}
        cancelLabel={t('order.cancelNo')}
        pending={cancel.isPending}
      >
        {t('order.cancelBody')}
      </ConfirmDialog>
      {isFormOpen && <ComplaintDialog complaint={complaint} onClose={onCloseReport} />}
    </>
  )
  const isLive = isOnItsWay(order.status)
  if (order.isFromPrescription) {
    return (
      <>
        <ChatPage
          order={order}
          isLive={isLive}
          chat={chat}
          view={view}
          onView={onView}
          head={<OrderHead order={order} />}
          compactHead={<OrderHead order={order} isCompact />}
          details={
            <>
              {side}
              {main}
            </>
          }
        />
        {questions}
      </>
    )
  }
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
                {`#${order.number}`}
              </bdi>
            </>
          }
          subtitle={cartStoreName(locale, order)}
          end={isLive && <LiveBadge />}
        />
      }
      hasNav={false}
      hasCart={false}
      className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6"
    >
      {/* On a phone everything is one column, with the money above the steps. */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">{main}</div>
      <div className="contents lg:flex lg:flex-col lg:gap-3">{side}</div>
      {questions}
    </ShopShell>
  )
}

/** One order, from the store to the door. */
export function OrderPage({ id, userId, view: chosen, onView, ...reporting }: { id: string; userId: string } & Reporting & Viewing) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const { data: order, error, isFetching, refetch } = useQuery(myOrderQuery(useSupabase(), id))
  const talk = order === undefined || order.kind === 'service' || (order.kind === 'order' && !order.isFromPrescription) ? null : order
  // An order that is over is looked at for its rating. Before that, and without an order, the talk comes first.
  // It is decided once: nobody loses the field under their fingers because the order arrived.
  const [firstView, setFirstView] = useState<ChatView | null>(null)
  if (order && firstView === null) setFirstView(order.kind === 'order' && !isOnItsWay(order.status) ? 'details' : 'chat')
  const view = chosen ?? firstView ?? 'chat'
  // Here, so that it goes on when the prescription becomes an order.
  const chat = useChat({
    requestId: id, me: 'customer', isOn: talk !== null, isVisible: isWide || view === 'chat', unread: talk?.unread ?? 0,
    version: talk && chatVersion(talk), keys: [MY_ORDERS_KEY],
  })
  if (!order) {
    const isMissing = error instanceof AppError && error.code === 'order_not_found'
    return (
      <ShopShell header={<TitleBar hasBack backTo="/orders" title={t('order.title')} />} hasNav={false} hasCart={false} className="flex flex-col">
        {!error && <Loading />}
        {error && !isMissing && <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />}
        {isMissing && (
          <div className="flex flex-1 flex-col justify-center">
            <EmptyState
              icon={ClipboardList}
              title={t('order.errors.not_found')}
              action={
                <Button asChild>
                  <Link to="/orders">{t('orders.title')}</Link>
                </Button>
              }
            />
          </div>
        )}
      </ShopShell>
    )
  }
  if (order.kind === 'service') return <ServicePage service={order} userId={userId} />
  // It becomes an order under the same link once its quote is accepted.
  if (order.kind === 'prescription') return <FollowPage prescription={order} userId={userId} chat={chat} view={view} onView={onView} />
  return <OrderView order={order} userId={userId} chat={chat} view={view} onView={onView} {...reporting} />
}
