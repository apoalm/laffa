import {
  ADMIN_ORDERS_KEY, adminCancelOrder, type AdminOrder, adminOrderQuery, assignOrder, type CenterDriver, markDelivered, markFailed, releaseOrder,
} from '@laffa/api'
import { AppError, formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Disclosure } from '@laffa/ui/components/disclosure'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Bike, Check, Undo2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail, Facts } from '../../dashboard/detail'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { useChange } from '../../dashboard/use-change'
import { AddressLines } from '../../orders/address-lines'
import { Box } from '../../orders/box'
import { CallLink } from '../../orders/call-link'
import { Columns } from '../../orders/columns'
import { type Failure, FailSheet } from '../../orders/fail-sheet'
import { ItemLine } from '../../orders/item-line'
import { OrderNote } from '../../orders/order-note'
import { storeName } from '../../orders/route-text'
import { AssignSheet } from './assign-sheet'
import { CancelSheet } from './cancel-sheet'
import { OrderBadge } from './order-badge'
import { OrderHistory } from './order-history'
import { type Action, ACTIONS, type Asked, isStillAsked } from './order-state'
import { useAlertOf, useLimits } from './use-open-orders'

type PersonBoxProps = { role: string; name: string; call?: { phone: string; label: string } | null; children?: ReactNode }

function PersonBox({ role, name, call, children }: PersonBoxProps) {
  return (
    <Box>
      <p className="text-hint font-semibold text-muted-foreground">{role}</p>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      {children}
      {call && (
        <div className="mt-3 flex flex-wrap">
          <CallLink {...call} className="lg:bg-card" />
        </div>
      )}
    </Box>
  )
}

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

/** `isOffline` says that the order could not be read the last time. */
function OrderPanel({ order, isOffline, onClose }: { order: AdminOrder; isOffline: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const alert = useAlertOf()?.(order)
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
  return (
    <Detail
      title={
        <>
          {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
        </>
      }
      // The header of a phone has no room for more than the state.
      badge={<OrderBadge status={order.status} alert={isWide ? alert : null} />}
      footer={
        actions.length > 0 && (
          <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
            {actions.map((action) => (
              <ActionButton key={action} action={action} onPress={() => setAsked({ action, status: order.status, driverId: order.driver?.id ?? null })} />
            ))}
          </div>
        )
      }
      onClose={onClose}
    >
      {/* A wide screen says it above the list. */}
      {isOffline && !isWide && <OfflineNotice />}
      {alert && (
        <Notice tone="warning">
          {t(`admin.orders.${alert.kind}`, { count: alert.minutes })}. {t(`admin.orders.${alert.kind}Hint`)}
        </Notice>
      )}
      {order.status === 'picked_up' && <Notice tone="info">{t('admin.orders.pickedUpNotice')}</Notice>}
      {isWide ? <Columns>{people}</Columns> : people}
      {note}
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
    </Detail>
  )
}

/** The order that is open in the list. */
export function AdminOrderDetail({ id, onClose }: { id: string; onClose(): void }) {
  const { data: order, error, isFetching, refetch } = useQuery(adminOrderQuery(useSupabase(), id))
  if (order) return <OrderPanel order={order} isOffline={error !== null} onClose={onClose} />
  return (
    <Detail onClose={onClose}>
      {error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}
    </Detail>
  )
}
