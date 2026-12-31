import {
  ADMIN_ORDERS_KEY, adminCancelOrder, type AdminOrder, adminOrderQuery, assignOrder, type CenterDriver, CHAT_KEY, chatVersion, markDelivered, markFailed, releaseOrder,
  watchPrescription,
} from '@laffa/api'
import { AppError, formatPrice, type OrderStatus } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Disclosure } from '@laffa/ui/components/disclosure'
import { Notice } from '@laffa/ui/components/notice'
import { Stars } from '@laffa/ui/components/stars'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { type ChatState, useChat } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Bike, Check, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail, Facts } from '../../dashboard/detail'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { useChange } from '../../dashboard/use-change'
import { AddressLines } from '../../orders/address-lines'
import { Box } from '../../orders/box'
import { ChatDetail, type ChatView } from '../../orders/chat-detail'
import { Columns } from '../../orders/columns'
import { type Failure, FailSheet } from '../../orders/fail-sheet'
import { ItemLine } from '../../orders/item-line'
import { OrderNote } from '../../orders/order-note'
import { PersonBox } from '../../orders/person-box'
import { PrescriptionBox } from '../../orders/prescription-box'
import { storeName } from '../../orders/route-text'
import { CustomerLink } from '../customers/customer-link'
import { AdminChat, ReadOnly } from './admin-chat'
import { AssignSheet } from './assign-sheet'
import { CancelSheet } from './cancel-sheet'
import { OrderBadge, useAlertText, type WorkAlert } from './order-badge'
import { OrderHistory } from './order-history'
import { type Action, ACTIONS, type Asked, isStillAsked } from './order-state'
import { PrescriptionPanel } from './prescription-detail'
import { ServicePanel } from './service-detail'
import { useAlertOf, useLimits } from './use-open-orders'

/** Everybody whom an admin may have to call. */
function People({ order }: { order: AdminOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: settings } = useLimits()
  const { driver, contact, failedBefore } = order
  const store = storeName(locale, order)
  const isRisky = settings && failedBefore >= settings.failed_orders_alert
  return (
    <>
      {driver && (
        <PersonBox
          role={t('admin.orders.driver')}
          name={driver.name}
          call={driver.phone ? { phone: driver.phone, label: t('merchant.orders.callDriver', { name: driver.name }) } : null}
        >
          {(order.status === 'driver_assigned' || order.status === 'picked_up') && (
            <p className="text-small text-muted-foreground">{t(order.status === 'picked_up' ? 'admin.orders.hasIt' : 'admin.orders.toStore')}</p>
          )}
        </PersonBox>
      )}
      <PersonBox role={t('admin.orders.store')} name={store} call={{ phone: order.store.phone, label: t('driver.orders.callStore', { name: store }) }}>
        <p className="text-small text-muted-foreground wrap-anywhere">
          <bdi>{order.store.address}</bdi>
        </p>
      </PersonBox>
      <PersonBox
        role={t('admin.orders.customer')}
        name={order.customerName}
        call={contact && { phone: contact.phone, label: t('driver.orders.callCustomer', { name: order.customerName }) }}
      >
        {contact && <AddressLines zone={order.zone} address={contact} />}
        {isRisky && (
          <Badge variant="soldout" className="mt-1">
            {t('admin.orders.failedBefore', { count: failedBefore })}
          </Badge>
        )}
        <p>
          <CustomerLink id={order.customerId} />
        </p>
      </PersonBox>
    </>
  )
}

const LOOK = {
  assign: { icon: Bike },
  release: { icon: Undo2, iconClass: 'rtl:-scale-x-100' },
  move: { icon: Bike, variant: 'secondary' },
  cancel: { variant: 'outline', className: 'text-danger' },
  deliver: { icon: Check },
  fail: { variant: 'outline', className: 'text-danger' },
} as const satisfies Record<Action, object>

function ActionButton({ action, onPress }: { action: Action; onPress(): void }) {
  const { t } = useTranslation()
  const look: { icon?: typeof Bike; iconClass?: string; variant?: 'secondary' | 'outline'; className?: string } = LOOK[action]
  const Icon = look.icon
  return (
    <Button type="button" variant={look.variant} onClick={onPress} className={`lg:flex-1 ${look.className ?? ''}`}>
      {Icon && <Icon aria-hidden className={look.iconClass} />}
      {t(`admin.orders.${action}`)}
    </Button>
  )
}

type Step =
  | { action: 'assign'; driver: CenterDriver; fromDriverId: string | null }
  | { action: 'release'; fromDriverId: string }
  | { action: 'cancel'; reason: string; from: Asked }
  | { action: 'deliver' }
  | { action: 'fail'; failure: Failure }

/** What an admin can do about it. Once the store is paid, the note about closing the order says that. */
function hintOf(kind: WorkAlert['kind'], status: OrderStatus) {
  if (kind === 'driverSuspended') return status === 'picked_up' ? 'admin.orders.driverSuspendedOutHint' : 'admin.orders.driverSuspendedHint'
  if (kind === 'storeSuspended') return status === 'pending' ? 'admin.orders.storeSuspendedNewHint' : 'admin.orders.storeSuspendedHint'
  return kind === 'noDriver' ? 'admin.orders.noDriverHint' : 'admin.orders.noAnswerHint'
}

type Talk = { chat: ChatState; view: ChatView; onView(view: ChatView): void }

/** How the customer liked it, and whether they complained. */
function Feedback({ order: { ratings, complaintId } }: { order: AdminOrder }) {
  const { t } = useTranslation()
  const stars = (count: number | null) => count !== null && <Stars value={count} label={t('admin.orders.feedback.stars', { count })} />
  if (ratings.store === null && ratings.driver === null && complaintId === null) return null
  return (
    <Box>
      <h3 className="pb-2 text-option font-extrabold">{t('admin.orders.feedback.title')}</h3>
      <Facts
        isInBox
        facts={[
          [t('admin.orders.store'), stars(ratings.store)],
          [t('admin.orders.driver'), stars(ratings.driver)],
          [
            t('admin.orders.feedback.complaint'),
            complaintId ? (
              <Link key="complaint" to="/admin/complaints/$complaintId" params={{ complaintId }} className="text-orange-700 underline focus-visible:outline-2 focus-visible:outline-ring">
                {t('admin.orders.feedback.openComplaint')}
              </Link>
            ) : (
              t('admin.orders.feedback.none')
            ),
          ],
        ]}
      />
    </Box>
  )
}

/** `isOffline` says that the order could not be read the last time. */
function OrderPanel({ order, talk, isOffline, onClose }: { order: AdminOrder; talk: Talk; isOffline: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const alert = useAlertOf()?.(order)
  const alertText = useAlertText()
  // Before a driver goes there, or another one, somebody has to ask whether there is anything to pick up.
  const isStoreNext = order.isStoreSuspended && alert && alert.kind !== 'storeSuspended' && (order.status === 'accepted' || order.status === 'driver_assigned')
  const [asked, setAsked] = useState<Asked | null>(null)
  const actions = ACTIONS[order.status] ?? []
  const asking = asked && isStillAsked(asked, order) ? asked : null
  const price = (cents: number) => formatPrice(cents, locale)

  const step = useChange(
    ADMIN_ORDERS_KEY,
    (next: Step) => {
      switch (next.action) {
        case 'assign':
          return assignOrder(client, { orderId: order.id, driverId: next.driver.id, fromDriverId: next.fromDriverId })
        case 'release':
          return releaseOrder(client, order.id, next.fromDriverId)
        case 'cancel':
          return adminCancelOrder(client, { orderId: order.id, reason: next.reason, fromStatus: next.from.status, fromDriverId: next.from.driverId })
        case 'deliver':
          return markDelivered(client, order.id)
        case 'fail':
          return markFailed(client, order.id, next.failure)
      }
    },
    // Said here and not with the answer, which would never come if the admin leaves the page before.
    { onDone: (done) => toast.success(doneText(done)) },
  )
  const doneText = (done: Step) => {
    if (done.action === 'assign') return t('admin.orders.assigned', { driver: `\u2068${done.driver.name}\u2069` })
    if (done.action === 'release') return t('admin.orders.released')
    return t(done.action === 'cancel' ? 'admin.orders.cancelled' : 'admin.orders.closed')
  }
  const send = (next: Step) =>
    step.mutate(next, {
      onSuccess: () => setAsked(null),
      onError(error) {
        const code = error instanceof AppError ? error.code : 'unknown'
        // The same question can be answered again, with another driver or when the connection is back.
        if (code !== 'network' && code !== 'driver_not_available') setAsked(null)
      },
    })
  const close = () => setAsked(null)
  const pending = step.isPending
  // Somebody else was faster: a driver, the store or another admin. What the admin does themselves is no surprise.
  const isOutdated = asked !== null && !asking && !pending
  useEffect(() => {
    if (!isOutdated) return
    toast.error(t('errors.order_changed'))
    setAsked(null)
  }, [isOutdated, t])

  const people = <People order={order} />
  const history = <OrderHistory order={order} />
  const money = (
    <Facts
      facts={[
        [t('admin.orders.pays'), price(order.payCents)],
        [t('admin.orders.collects'), price(order.collectCents)],
        [t('admin.orders.deliveryFee'), price(order.feeCents)],
        [t('admin.orders.laffaPays'), order.laffaCents > 0 && price(order.laffaCents)],
      ]}
    />
  )
  const items = (
    <Disclosure isInPanel title={t('driver.orders.items')} badge={<Badge variant="rx">{t('merchant.orders.items', { count: order.items.length })}</Badge>}>
      <ul className="-my-2.5 divide-y divide-sand-200">
        {order.items.map((item) => (
          <ItemLine key={item.id} item={item} />
        ))}
      </ul>
    </Disclosure>
  )
  const note = order.note && <OrderNote text={order.note} />
  const frame = {
    title: (
      <>
        {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
      </>
    ),
    // The header of a phone has no room for how long somebody waits.
    badge: <OrderBadge work={order} alert={alert && (isWide || !('minutes' in alert)) ? alert : null} />,
  }
  const footer = actions.length > 0 && (
          <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
            {actions.map((action) => (
              <ActionButton key={action} action={action} onPress={() => setAsked({ action, status: order.status, driverId: order.driver?.id ?? null })} />
            ))}
          </div>
        )
  const notices = (
    <>
      {/* A wide screen says it above the list. */}
      {isOffline && !isWide && <OfflineNotice />}
      {isStoreNext && (
        <Notice tone="warning">
          {t('admin.orders.storeSuspended')}. {t('admin.orders.storeSuspendedHint')}
        </Notice>
      )}
      {alert && (
        <Notice tone="warning">
          {alertText(alert)}. {t(hintOf(alert.kind, order.status))}
        </Notice>
      )}
      {order.status === 'picked_up' && <Notice tone="info">{t('admin.orders.pickedUpNotice')}</Notice>}
    </>
  )
  const photos = order.prescriptionPaths.length > 0 && <PrescriptionBox paths={order.prescriptionPaths} />
  const questions = (
    <>
      {(asking?.action === 'assign' || asking?.action === 'move') && (
        <AssignSheet
          order={order}
          pending={pending}
          onAnswer={(driver) => send({ action: 'assign', driver, fromDriverId: asking.driverId })}
          onClose={close}
        />
      )}
      {asking?.action === 'cancel' && (
        <CancelSheet order={order} pending={pending} onAnswer={(reason) => send({ action: 'cancel', reason, from: asking })} onClose={close} />
      )}
      {asking?.action === 'fail' && <FailSheet pending={pending} onAnswer={(failure) => send({ action: 'fail', failure })} onClose={close} />}
      <ConfirmSheet
        open={asking?.action === 'release'}
        onOpenChange={close}
        title={t('admin.orders.releaseTitle', { driver: `\u2068${order.driver?.name ?? ''}\u2069` })}
        hint={t('admin.orders.releaseBody')}
        confirmLabel={t('admin.orders.release')}
        cancelLabel={t('common.back')}
        pending={pending}
        onConfirm={() => asking?.driverId && send({ action: 'release', fromDriverId: asking.driverId })}
      />
      <ConfirmSheet
        open={asking?.action === 'deliver'}
        onOpenChange={close}
        title={t('admin.orders.deliverTitle')}
        hint={t('admin.orders.deliverBody')}
        confirmLabel={t('admin.orders.deliverConfirm')}
        cancelLabel={t('common.back')}
        pending={pending}
        onConfirm={() => send({ action: 'deliver' })}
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
          notices={notices}
          talk={<AdminChat chat={talk.chat} customerName={order.customerName} storeName={storeName(locale, order)} />}
          writer={<ReadOnly />}
          details={
            <>
              {photos}
              {items}
              <Box>{money}</Box>
              {history}
              <Feedback order={order} />
              {people}
            </>
          }
          footer={footer}
          onClose={onClose}
        />
        {questions}
      </>
    )
  }
  return (
    <Detail {...frame} footer={footer} onClose={onClose}>
      {notices}
      {isWide ? <Columns>{people}</Columns> : people}
      {note}
      {photos}
      {items}
      {isWide ? (
        <Columns>
          {history}
          <Box>{money}</Box>
        </Columns>
      ) : (
        <>
          {history}
          {money}
        </>
      )}
      <Feedback order={order} />
      {questions}
    </Detail>
  )
}

/** The order that is open in the list, or the prescription until it is one. */
export function AdminOrderDetail({ id, view: chosen, onView, onClose }: { id: string; view: ChatView | null; onView(view: ChatView): void; onClose(): void }) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const isWide = useIsWide()
  const { data: order, error, isFetching, refetch } = useQuery(adminOrderQuery(client, id))
  const work = order === undefined || order.kind === 'service' || (order.kind === 'order' && !order.isFromPrescription) ? null : order
  const hasChat = work !== null
  // What an admin can do is in the details of an order. Without one, the talk is what there is.
  const [firstView, setFirstView] = useState<ChatView | null>(null)
  if (order && firstView === null) setFirstView(order.kind === 'prescription' ? 'chat' : 'details')
  const view = chosen ?? firstView ?? 'chat'
  const chat = useChat({
    requestId: id, me: null, isOn: hasChat, isVisible: isWide || view === 'chat', unread: 0,
    version: work && chatVersion(work), keys: [[...ADMIN_ORDERS_KEY, 'one', id]],
  })
  // The lists wait for a pause between two messages, and the chat in front of somebody does not.
  useEffect(() => {
    if (hasChat) return watchPrescription(client, id, () => void queryClient.invalidateQueries({ queryKey: [...CHAT_KEY, id] }))
  }, [hasChat, client, id, queryClient])
  if (order?.kind === 'service') return <ServicePanel service={order} isOffline={error !== null} onClose={onClose} />
  const talk = { chat, view, onView }
  if (order?.kind === 'prescription') return <PrescriptionPanel request={order} {...talk} isOffline={error !== null} onClose={onClose} />
  if (order) return <OrderPanel order={order} talk={talk} isOffline={error !== null} onClose={onClose} />
  return (
    <Detail onClose={onClose}>
      {error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}
    </Detail>
  )
}
