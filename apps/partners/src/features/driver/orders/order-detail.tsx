import { type DriverOrder, driverOrderQuery, DRIVING_KEY, markDelivered, markFailed, markPickedUp } from '@laffa/api'
import { AppError, formatDateTime, formatPrice, nameIn } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Disclosure } from '@laffa/ui/components/disclosure'
import { Notice } from '@laffa/ui/components/notice'
import { Sheet } from '@laffa/ui/components/sheet'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Check, Headset, MessageSquareWarning, PackageCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { CustomerBox } from '../../orders/customer-box'
import { type Failure, FailSheet } from '../../orders/fail-sheet'
import { ItemLine } from '../../orders/item-line'
import { OrderNote } from '../../orders/order-note'
import { PayBox } from '../../orders/pay-box'
import { ReportCard } from '../../orders/report-card'
import { storeName } from '../../orders/route-text'
import { SealedBag } from '../../orders/sealed-bag'
import { StepBar } from '../../orders/step-bar'
import { useShift } from '../shift/shift'
import { mustGoBack, orderState } from './order-state'
import { ReportSheet } from './report-sheet'
import { StoreBox } from './store-box'

type Step = { kind: 'pickUp' } | { kind: 'deliver' } | { kind: 'fail'; failure: Failure }

function Items({ order }: { order: DriverOrder }) {
  const { t } = useTranslation()
  if (order.hasPrescription) return <SealedBag />
  const list = (
    <ul className="-my-2.5 divide-y divide-sand-200">
      {order.items.map((item) => (
        <ItemLine key={item.id} item={item} hidePrice />
      ))}
    </ul>
  )
  const count = <Badge variant="rx">{t('merchant.orders.items', { count: order.items.length })}</Badge>
  // At the store the driver checks them one by one. Later they are only there to look up.
  if (order.status !== 'driver_assigned') return <Disclosure title={t('driver.orders.items')} badge={count}>{list}</Disclosure>
  return (
    <Box>
      <div className="flex items-center justify-between gap-2 pb-3">
        <h3 className="text-option font-extrabold">{t('driver.orders.items')}</h3>
        {count}
      </div>
      {list}
    </Box>
  )
}

/** The way to the store and to the customer, with one amount and one button at a time. */
function OnTheWay({ order }: { order: DriverOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const isWide = useIsWide()
  const isAtCustomer = order.status === 'picked_up'
  const store = <StoreBox order={order} now={now} />
  const customer = order.contact && <CustomerBox name={order.customerName} zone={order.zone} contact={order.contact} />
  const note = order.note && <OrderNote text={order.note} />
  const price = (cents: number) => formatPrice(cents, locale)
  return (
    <>
      <StepBar steps={[t('driver.orders.stepStore'), t('driver.orders.stepCustomer')]} at={isAtCustomer ? 1 : 0} />
      {isAtCustomer && order.collectCents === 0 ? (
        <PayBox title={t('driver.orders.collectNone')} hint={t('driver.orders.collectNoneHint')} />
      ) : isAtCustomer ? (
        <PayBox title={t('driver.orders.collect')} hint={t('driver.orders.cash')} cents={order.collectCents} />
      ) : (
        <PayBox title={t('driver.orders.payStore')} hint={t('driver.orders.payStoreHint')} cents={order.payCents} />
      )}
      {/* The next place comes first. A driver may have to call the other one all the same. */}
      {isWide ? (
        <Columns>
          {isAtCustomer ? customer : store}
          {isAtCustomer ? store : customer}
        </Columns>
      ) : (
        (isAtCustomer ? customer : store)
      )}
      {/* The store hands over the items, and the customer opens the door. */}
      {isAtCustomer && note}
      <Items order={order} />
      {!isAtCustomer && note}
      {!isWide && (isAtCustomer ? store : customer)}
      <Facts
        facts={[
          isAtCustomer ? [t('driver.orders.paidStore'), price(order.payCents)] : [t('driver.orders.collect'), price(order.collectCents)],
          [t('driver.orders.earn'), price(order.earnCents)],
          [t('driver.orders.laffaAdds'), order.laffaCents > 0 && price(order.laffaCents)],
        ]}
      />
    </>
  )
}

/** An order that is over for the driver, or that only has to go back. */
function Over({ order }: { order: DriverOrder }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const [isReporting, setIsReporting] = useState(false)
  const { name, amount } = orderState(order)
  const price = (cents: number) => formatPrice(cents, locale)
  const isCancelled = name === 'cancelled'
  const isGoingBack = name === 'toReturn'
  const canReport = isGoingBack && !order.reports.some((report) => report.status === 'open')
  return (
    <>
      {isCancelled && (
        <Notice tone="error" title={t('driver.orders.cancelledTitle')}>
          {t('driver.orders.cancelledBody')}
        </Notice>
      )}
      {isGoingBack ? (
        <>
          <Notice tone="error" title={t('driver.orders.returnTitle', { amount: price(order.payCents) })}>
            {t('driver.orders.returnBody')}
          </Notice>
          <StoreBox order={order} now={now} />
          {canReport && (
            <Button type="button" variant="ghost" block onClick={() => setIsReporting(true)} className="text-danger">
              <MessageSquareWarning aria-hidden />
              {t('driver.orders.report')}
            </Button>
          )}
        </>
      ) : (
        amount &&
        amount[1] !== null && (
          <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-3 text-teal-700">
            <p className="font-extrabold">{t(`driver.orders.${amount[0]}`)}</p>
            <p className="text-h3">{price(amount[1])}</p>
          </div>
        )
      )}
      {order.reports.map((report) => (
        <ReportCard key={report.id} title={t('driver.orders.report')} report={report} />
      ))}
      <Facts
        facts={[
          [t('driver.orders.deliveredAt'), order.deliveredAt && formatDateTime(order.deliveredAt, locale)],
          [t('merchant.orders.failure.label'), order.failure && t(`merchant.orders.failure.${order.failure}`)],
          [t('driver.orders.store'), !isGoingBack && <bdi key="store">{storeName(locale, order)}</bdi>],
          [t('driver.orders.customerZone'), !isGoingBack && nameIn(locale, order.zone)],
          [t('driver.orders.paidStore'), !isCancelled && price(order.payCents)],
          [t('driver.orders.collected'), name === 'delivered' && price(order.collectCents)],
          [t('driver.orders.laffaAdded'), name === 'delivered' && order.laffaCents > 0 && price(order.laffaCents)],
        ]}
      />
      <Items order={order} />
      {canReport && isReporting && <ReportSheet orderId={order.id} onClose={() => setIsReporting(false)} />}
    </>
  )
}

function OrderPanel({ order, onClose }: { order: DriverOrder; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const client = useSupabase()
  const navigate = useNavigate()
  const { orders, supportPhone, see } = useShift()
  const [asking, setAsking] = useState<Step['kind'] | 'cannot' | null>(null)
  const { name, look } = orderState(order)
  const isToStore = order.status === 'driver_assigned'
  const isToCustomer = order.status === 'picked_up'
  const price = (cents: number) => formatPrice(cents, locale)

  useEffect(() => see(order.id), [see, order.id])

  const step = useChange(
    DRIVING_KEY,
    (next: Step) => {
      if (next.kind === 'pickUp') return markPickedUp(client, order.id)
      return next.kind === 'deliver' ? markDelivered(client, order.id) : markFailed(client, order.id, next.failure)
    },
    { quiet: true },
  )
  const send = (next: Step) =>
    step.mutate(next, {
      onSuccess() {
        setAsking(null)
        // The items are with the driver still, or the customer is next.
        if (next.kind === 'pickUp' || (next.kind === 'fail' && order.isReturnable)) return
        if (next.kind === 'deliver') {
          toast.success(t('driver.orders.deliveredToast', { number: `#${order.number}`, amount: price(order.earnCents) }))
        }
        const other = isWide && orders.find((one) => one.id !== order.id && !mustGoBack(one))
        void (other
          ? navigate({ to: '/driver/orders/$orderId', params: { orderId: other.id }, search: { tab: 'mine' }, replace: true })
          : navigate({ to: '/driver/orders', search: { tab: 'mine' }, replace: true }))
      },
      onError(error) {
        const code = error instanceof AppError ? error.code : 'unknown'
        // The page says itself that the order is gone.
        if (code !== 'order_not_found') toast.error(t(`errors.${code}`))
        if (code !== 'network') setAsking(null)
      },
    })

  const cannot = (
    <Button type="button" variant={isWide ? 'outline' : 'ghost'} onClick={() => setAsking('cannot')} className={isWide ? 'flex-1' : 'w-full'}>
      <Headset aria-hidden />
      {t('driver.orders.cannot')}
    </Button>
  )
  const footer = isToStore ? (
    <div className="flex gap-3">
      <Button type="button" onClick={() => setAsking('pickUp')} className="flex-1">
        <PackageCheck aria-hidden />
        {t('driver.orders.pickUp')}
      </Button>
      {isWide && cannot}
    </div>
  ) : isToCustomer ? (
    <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
      <Button type="button" onClick={() => setAsking('deliver')} className="lg:flex-1">
        <Check aria-hidden />
        {t('driver.orders.deliver')}
      </Button>
      <Button type="button" variant="outline" onClick={() => setAsking('fail')} className="text-danger lg:flex-1">
        {t('driver.orders.fail')}
      </Button>
    </div>
  ) : undefined
  return (
    <Detail
      title={
        <>
          {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
        </>
      }
      badge={<Badge variant={look}>{t(`driver.orders.state.${name}`)}</Badge>}
      footer={footer}
      onClose={onClose}
    >
      {isToStore || isToCustomer ? <OnTheWay order={order} /> : <Over order={order} />}
      {isToStore && !isWide && cannot}
      {isToCustomer && <SupportButton phone={supportPhone} variant="ghost" />}
      <ConfirmSheet
        open={asking === 'pickUp' && isToStore}
        onOpenChange={() => setAsking(null)}
        title={t('driver.orders.pickUpTitle')}
        hint={t('driver.orders.pickUpBody', { amount: price(order.payCents) })}
        confirmLabel={t('driver.orders.pickUpConfirm')}
        cancelLabel={t('driver.orders.notYet')}
        pending={step.isPending}
        onConfirm={() => send({ kind: 'pickUp' })}
      />
      <ConfirmSheet
        open={asking === 'deliver' && isToCustomer}
        onOpenChange={() => setAsking(null)}
        title={order.collectCents === 0 ? t('driver.orders.deliverTitleFree') : t('driver.orders.deliverTitle', { amount: price(order.collectCents) })}
        hint={t(order.collectCents === 0 ? 'driver.orders.deliverBodyFree' : 'driver.orders.deliverBody')}
        confirmLabel={t('driver.orders.deliverConfirm')}
        cancelLabel={t('driver.orders.notYet')}
        pending={step.isPending}
        onConfirm={() => send({ kind: 'deliver' })}
      />
      {asking === 'fail' && isToCustomer && (
        <FailSheet pending={step.isPending} onAnswer={(failure) => send({ kind: 'fail', failure })} onClose={() => setAsking(null)}>
          <Notice tone="info">{t(order.isReturnable ? 'driver.orders.failReturns' : 'driver.orders.failKept', { amount: price(order.payCents) })}</Notice>
        </FailSheet>
      )}
      <Sheet open={asking === 'cannot' && isToStore} onOpenChange={() => setAsking(null)} title={t('driver.orders.cannotTitle')} hint={t('driver.orders.cannotBody')}>
        <div className="flex flex-col gap-2 pt-2">
          <SupportButton phone={supportPhone} />
          <Button type="button" variant="ghost" block onClick={() => setAsking(null)}>
            {t('common.back')}
          </Button>
        </div>
      </Sheet>
    </Detail>
  )
}

/** The order that is open in the list. */
export function DriverOrderDetail({ id, onClose }: { id: string; onClose(): void }) {
  const { t } = useTranslation()
  const { userId } = useShift()
  const { data: order, error, isFetching, refetch } = useQuery(driverOrderQuery(useSupabase(), id, userId))
  // What was read before is worth nothing then: the driver must not go on with it.
  const isGone = error instanceof AppError && error.code === 'order_not_found'
  if (order && !isGone) return <OrderPanel order={order} onClose={onClose} />
  return (
    <Detail onClose={onClose}>
      {isGone ? (
        <p className="py-8 text-center text-muted-foreground">{t('driver.orders.gone')}</p>
      ) : error ? (
        <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
