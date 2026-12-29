import { acceptOrder, confirmReturn, type Order, orderQuery, ORDERS_KEY, type OrderTab, rejectOrder, waitsForReturn, workTab } from '@laffa/api'
import { AppError, formatDateTime, formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Bike, Check, PackageCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { ChatWriter } from '@laffa/web-core/components/prescription-chat'
import { type ChatState, useChat } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useNow } from '../../../lib/use-now'
import { Detail, DetailPart, Facts } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { ItemLine } from '../../orders/item-line'
import { OrderNote } from '../../orders/order-note'
import { PrescriptionBox } from '../../orders/prescription-box'
import { ChatDetail, type ChatView, useIsBeside } from '../../orders/chat-detail'
import { PharmacyChat } from '../prescriptions/pharmacy-chat'
import { RequestPanel } from '../prescriptions/request-panel'
import { useReception } from '../reception/reception'
import { AcceptSheet } from './accept-sheet'
import { CallDriver, OrderAge } from './order-card'
import { orderState } from './order-state'
import { RejectSheet } from './reject-sheet'

type Answer = { kind: 'accept'; minutes: number } | { kind: 'reject'; reason: string } | { kind: 'return' }

type Talk = { chat: ChatState; view: ChatView; onView(view: ChatView): void }

function OrderPanel({ order, talk, onClose }: { order: Order; talk: Talk; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const navigate = useNavigate()
  const client = useSupabase()
  const now = useNow()
  const { newOrders } = useReception()
  const [asking, setAsking] = useState<Answer['kind'] | null>(null)
  const { text, look } = orderState(t, order, now)
  const number = `#${order.number}`
  const amount = formatPrice(order.totalCents, locale)
  const discount = (cents: number) => cents > 0 && <span className="text-success">−{formatPrice(cents, locale)}</span>

  const answer = useChange(ORDERS_KEY, (given: Answer) => {
    if (given.kind === 'accept') return acceptOrder(client, order.id, given.minutes)
    return given.kind === 'reject' ? rejectOrder(client, order.id, given.reason) : confirmReturn(client, order.id)
  })
  const send = (given: Answer) =>
    answer.mutate(given, {
      onSuccess() {
        setAsking(null)
        if (given.kind === 'return') return
        toast.success(t(given.kind === 'accept' ? 'merchant.orders.acceptedToast' : 'merchant.orders.rejectedToast', { number }))
        const next = newOrders.find(({ id }) => id !== order.id)
        void (isWide && next
          ? navigate({ to: '/merchant/orders/$orderId', params: { orderId: next.id }, search: { tab: 'new' }, replace: true })
          : navigate({ to: '/merchant/orders', search: { tab: 'new' }, replace: true }))
      },
      onError(error) {
        // There is nothing left to ask: the order below shows what became of it.
        if (error instanceof AppError && (error.code === 'order_changed' || error.code === 'order_not_found')) setAsking(null)
      },
    })

  const isPending = order.status === 'pending'
  const isReturn = waitsForReturn(order)
  // Nothing is paid for what the store or somebody else called off.
  const hasPay = order.status !== 'rejected' && order.status !== 'cancelled' && order.status !== 'failed'
  const isPaid = order.status === 'picked_up' || order.status === 'delivered'
  const frame = {
    title: (
      <>
        {t('merchant.orders.order')} <bdi>{number}</bdi>
      </>
    ),
    badge: <Badge variant={look}>{text}</Badge>,
    action: <OrderAge order={order} now={now} />,
  }
  const footer = isPending ? (
          <div className="flex gap-3">
            <Button onClick={() => setAsking('accept')} className="flex-1">
              <Check aria-hidden />
              {t('merchant.orders.accept')}
            </Button>
            <Button variant="outline" onClick={() => setAsking('reject')} className="text-danger">
              {t('merchant.orders.reject')}
            </Button>
          </div>
        ) : (
          isReturn && (
            <Button block onClick={() => setAsking('return')}>
              <PackageCheck aria-hidden />
              {t('merchant.orders.returned')}
            </Button>
          )
        )
  const content = (
    <>
      {isReturn && <Notice tone="error">{t('merchant.orders.returnNotice', { amount })}</Notice>}
      {order.driver && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3 text-teal-700">
            <Bike aria-hidden className="size-5 shrink-0" />
            <p className="min-w-0 text-small">
              <span className="block font-extrabold wrap-anywhere">
                <bdi>{order.driver.name}</bdi>
              </span>
              {t(order.status === 'driver_assigned' ? 'merchant.orders.driverComing' : order.status === 'picked_up' ? 'merchant.orders.driverHasIt' : 'merchant.orders.driver')}
            </p>
          </div>
          <CallDriver driver={order.driver} className="bg-card" />
        </div>
      )}
      <DetailPart>
        <ul className="-my-2.5 divide-y divide-sand-200">
          {order.items.map((item) => (
            <ItemLine key={item.id} item={item} />
          ))}
        </ul>
      </DetailPart>
      {order.prescriptionPaths.length > 0 && <PrescriptionBox paths={order.prescriptionPaths} hint={isPending ? t('merchant.rx.check') : undefined} />}
      {order.note && <OrderNote text={order.note} />}
      <Facts
        facts={[
          [t('merchant.orders.customer'), <bdi key="customer">{order.customerName}</bdi>],
          [t('merchant.orders.zone'), nameIn(locale, order.zone)],
          [
            t('merchant.orders.accepted'),
            order.acceptedAt &&
              t('merchant.orders.acceptedValue', { time: formatDateTime(order.acceptedAt, locale), count: order.prepMinutes ?? 0 }),
          ],
          [t('merchant.orders.failure.label'), order.failure ? t(`merchant.orders.failure.${order.failure}`) : order.reason && <bdi>{order.reason}</bdi>],
          [t('merchant.orders.itemsPrice'), formatPrice(order.originalCents, locale)],
          [t('merchant.orders.itemsDiscount'), discount(order.itemsDiscountCents)],
          [t('merchant.orders.orderDiscount'), discount(order.orderDiscountCents)],
        ]}
      />
      {hasPay && (
        <div data-pay className="flex items-center justify-between gap-3 rounded-xl bg-navy-800 px-4 py-3 text-white">
          <div>
            <p className="font-extrabold">{t(isPaid ? 'merchant.orders.driverPaid' : 'merchant.orders.driverPays')}</p>
            {!isPaid && <p className="text-hint">{t('merchant.orders.cashAtPickup')}</p>}
          </div>
          <p className="text-h3 text-yellow-300">{amount}</p>
        </div>
      )}
    </>
  )
  const questions = (
    <>
      {asking === 'accept' && (
        <AcceptSheet pending={answer.isPending} onAnswer={(minutes) => send({ kind: 'accept', minutes })} onClose={() => setAsking(null)} />
      )}
      {asking === 'reject' && (
        <RejectSheet pending={answer.isPending} onAnswer={(reason) => send({ kind: 'reject', reason })} onClose={() => setAsking(null)} />
      )}
      <ConfirmSheet
        open={asking === 'return'}
        onOpenChange={() => setAsking(null)}
        title={t('merchant.orders.returnTitle')}
        hint={t('merchant.orders.returnBody', { amount })}
        confirmLabel={t('merchant.orders.returnConfirm')}
        cancelLabel={t('merchant.orders.notYet')}
        pending={answer.isPending}
        onConfirm={() => send({ kind: 'return' })}
      />
    </>
  )
  if (order.isFromPrescription) {
    return (
      <>
        <ChatDetail
          {...frame}
          view={talk.view}
          onView={talk.onView}
          unread={order.unread}
          talk={<PharmacyChat chat={talk.chat} customerName={order.customerName} />}
          writer={<ChatWriter state={talk.chat} label={t('merchant.rx.chat.write')} />}
          details={content}
          footer={footer}
          onClose={onClose}
        />
        {questions}
      </>
    )
  }
  return (
    <Detail {...frame} footer={footer} onClose={onClose}>
      {content}
      {questions}
    </Detail>
  )
}

/** The order that is open in the list. */
export function OrderDetail({ id, tab, view: chosen }: { id: string; tab: OrderTab; view: ChatView | null }) {
  const navigate = useNavigate()
  const isBeside = useIsBeside()
  const { watchChat } = useReception()
  const order = useQuery(orderQuery(useSupabase(), id))
  const work = order.data
  const hasChat = work !== undefined && (work.kind === 'prescription' || work.isFromPrescription)
  // What has to be done with an order is in its details, and before there is one the talk comes first.
  // It is decided once: nobody loses the field under their fingers because the order arrived.
  const [firstView, setFirstView] = useState<ChatView | null>(null)
  if (work && firstView === null) setFirstView(work.kind === 'order' && workTab(work) === 'done' ? 'details' : 'chat')
  const view = chosen ?? firstView ?? 'chat'
  const [isCovered, setIsCovered] = useState(false)
  const isVisible = hasChat && !isCovered && (isBeside || view === 'chat')
  // Here, so that it goes on when the prescription becomes an order.
  const chat = useChat({
    requestId: id, me: 'pharmacy', isOn: hasChat, isVisible, unread: hasChat ? work.unread : 0,
    version: `${work?.status} ${work?.kind === 'prescription' ? work.quotedAt : ''}`, keys: [ORDERS_KEY],
  })
  useEffect(() => {
    if (isVisible) return watchChat(id)
  }, [isVisible, id, watchChat])
  const onView = (next: ChatView) => void navigate({ to: '.', search: (old) => ({ ...old, view: next }), replace: true, resetScroll: false })
  // Back to where the order is now: it may have moved to another tab.
  const close = () => void navigate({ to: '/merchant/orders', search: { tab: order.data ? workTab(order.data) : tab } })
  if (order.data?.kind === 'prescription') return <RequestPanel request={order.data} chat={chat} view={view} onView={onView} onCover={setIsCovered} onClose={close} />
  if (order.data) return <OrderPanel order={order.data} talk={{ chat, view, onView }} onClose={close} />
  return (
    <Detail onClose={close}>
      {order.isError ? (
        <LoadFailed error={order.error} isRetrying={order.isFetching} onRetry={() => void order.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
