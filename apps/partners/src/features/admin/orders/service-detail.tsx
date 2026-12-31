import {
  ADMIN_ORDERS_KEY, adminCancelService, type AdminService, assignService, type CenterCraftsman, completeService, releaseService,
} from '@laffa/api'
import { AppError, cairoDaysAgo, formatClock, formatDateTime, formatPrice, joinList, periodEnd, type ServiceStatus } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Notice } from '@laffa/ui/components/notice'
import { Stars } from '@laffa/ui/components/stars'
import { toast } from '@laffa/ui/components/toaster'
import { WhenBadge } from '@laffa/web-core/components/when-badge'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { Check, Undo2, Wrench } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { useChange } from '../../dashboard/use-change'
import { useRequestName } from '../../craftsman/jobs/job-state'
import { ProblemPhotos } from '../../craftsman/jobs/problem-photos'
import { AddressLines } from '../../orders/address-lines'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { PersonBox } from '../../orders/person-box'
import { ReasonSheet } from '../../orders/reason-sheet'
import { CustomerLink } from '../customers/customer-link'
import { CraftsmanSheet } from './craftsman-sheet'
import { OrderBadge, useAlertText } from './order-badge'
import { ServiceHistory } from './service-history'
import { useAlertOf } from './use-open-orders'

type Action = 'assign' | 'release' | 'move' | 'finish' | 'cancel'
/** What an admin may do, the likeliest first. Once there is a price, it stays with its craftsman. */
const ACTIONS: Partial<Record<ServiceStatus, readonly Action[]>> = {
  pending: ['assign', 'cancel'],
  accepted: ['release', 'move', 'cancel'],
  quoted: ['cancel'],
  approved: ['finish', 'cancel'],
}
/** Whether its hours are over. Nobody is offered it any more then, so it can only go to somebody whom an admin called. */
const isPast = ({ on, period }: AdminService, now: number) => on !== null && period !== null && Date.parse(periodEnd(on, period)) <= now
const LOOKS = {
  assign: { icon: Wrench },
  release: { icon: Undo2, iconClass: 'rtl:-scale-x-100' },
  move: { icon: Wrench },
  finish: { icon: Check },
  cancel: { variant: 'outline', className: 'text-danger' },
} as const satisfies Record<Action, object>
const HINTS = { noCraftsman: 'admin.craft.noCraftsmanHint', timePassed: 'admin.craft.timePassedHint', stillOpen: 'admin.craft.stillOpenHint' } as const
const REASONS = ['admin.craft.reasons.noCraftsman', 'admin.craft.reasons.noAnswer', 'admin.orders.reasons.customer'] as const

function ActionButton({ action, isFirst, onPress }: { action: Action; isFirst: boolean; onPress(): void }) {
  const { t } = useTranslation()
  const look: { icon?: typeof Wrench; iconClass?: string; variant?: 'outline'; className?: string } = LOOKS[action]
  const Icon = look.icon
  return (
    <Button type="button" variant={look.variant ?? (isFirst ? undefined : 'secondary')} onClick={onPress} className={`lg:flex-1 ${look.className ?? ''}`}>
      {Icon && <Icon aria-hidden className={look.iconClass} />}
      {t(`admin.craft.${action}`)}
    </Button>
  )
}

const Title = ({ children }: { children: ReactNode }) => <h3 className="pb-2 text-option font-extrabold">{children}</h3>

function CraftsmanBox({ craftsman }: { craftsman: NonNullable<AdminService['craftsman']> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { name, phone, rating, ratingCount, jobs } = craftsman
  const record = [
    ...(rating === null ? [] : [t('merchant.store.rating', { rating: rating.toFixed(1), count: ratingCount })]),
    jobs > 0 ? t('craft.jobs', { count: jobs }) : t('craft.isNew'),
  ]
  return (
    <PersonBox role={t('admin.craft.craftsman')} name={name} call={phone ? { phone, label: t('admin.orders.callFor', { name }) } : null}>
      <p className="text-small text-muted-foreground">{joinList(locale, record)}</p>
    </PersonBox>
  )
}

function CustomerBox({ service: { customerId, customerName, contact, zone, cancelledBefore } }: { service: AdminService }) {
  const { t } = useTranslation()
  return (
    <PersonBox role={t('admin.orders.customer')} name={customerName} call={contact && { phone: contact.phone, label: t('driver.orders.callCustomer', { name: customerName }) }}>
      {contact && <AddressLines zone={zone} address={contact} />}
      {cancelledBefore > 0 && (
        <Badge variant="soldout" className="mt-1">
          {t('admin.craft.cancelledBefore', { count: cancelledBefore })}
        </Badge>
      )}
      <p>
        <CustomerLink id={customerId} />
      </p>
    </PersonBox>
  )
}

function ProblemBox({ service }: { service: AdminService }) {
  const { t } = useTranslation()
  return (
    <Box>
      <Title>{t('craftsman.job.problem')}</Title>
      <p className="mb-3 text-small whitespace-pre-line wrap-anywhere">
        <bdi>{service.description}</bdi>
      </p>
      <ProblemPhotos paths={service.photos} />
      <p className="mt-3">
        <WhenBadge when={service} now={useNow()} />
      </p>
    </Box>
  )
}

/** The price while the customer decides, or the work goes on. */
function PriceBox({ quote }: { quote: NonNullable<AdminService['quote']> }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const time = cairoDaysAgo(quote.at, now) === 0 ? formatClock(quote.at, locale) : formatDateTime(quote.at, locale)
  return (
    <Box>
      <Title>{t('craftsman.job.price')}</Title>
      <p className="text-h2">{formatPrice(quote.cents, locale)}</p>
      <p className="text-small whitespace-pre-line wrap-anywhere text-muted-foreground">
        <bdi>{quote.work}</bdi>
      </p>
      {quote.before && <p className="mt-1 text-hint text-muted-foreground">{t('admin.craft.priceWas', { price: formatPrice(quote.before.cents, locale), time })}</p>}
    </Box>
  )
}

/** What was agreed, once it is over. Laffa took nothing of it. */
function MoneyBox({ quote, isDone }: { quote: NonNullable<AdminService['quote']>; isDone: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Box>
      <Title>{t('admin.craft.money')}</Title>
      <Facts
        isInBox
        facts={[
          [t(isDone ? 'admin.craft.agreed' : 'craftsman.job.price'), formatPrice(quote.cents, locale)],
          [t('admin.craft.before'), quote.before && formatPrice(quote.before.cents, locale)],
          [t('admin.craft.payment'), isDone && t('admin.craft.cash')],
          [t('admin.craft.work'), <bdi key="work" className="whitespace-pre-line">{quote.work}</bdi>],
        ]}
      />
    </Box>
  )
}

function Feedback({ service: { review, complaints } }: { service: AdminService }) {
  const { t } = useTranslation()
  if (!review && complaints.length === 0) return null
  return (
    <Box>
      <Title>{t('admin.orders.feedback.title')}</Title>
      <Facts
        isInBox
        facts={[
          [t('admin.craft.craftsman'), review && <Stars value={review.stars} label={t('admin.orders.feedback.stars', { count: review.stars })} />],
          [t('admin.craft.comment'), review?.comment && <bdi key="comment">{review.comment}</bdi>],
          [t('reviews.theReply'), review?.reply && <bdi key="reply">{review.reply}</bdi>],
          [
            t('admin.orders.feedback.complaint'),
            complaints.length > 0 && (
              <span className="flex flex-col items-end">
                {complaints.map(({ id, kind }) => (
                  <Link
                    key={id}
                    to="/admin/complaints/$complaintId"
                    params={{ complaintId: id }}
                    className="inline-flex min-h-8 items-center text-orange-700 underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {t(`admin.complaints.kind.${kind}`)}
                  </Link>
                ))}
              </span>
            ),
          ],
        ]}
      />
    </Box>
  )
}

/** A question, with what the admin saw when it was asked. */
type Asked = { action: Action; status: ServiceStatus; craftsmanId: string | null }
type Step =
  | { action: 'assign'; craftsman: CenterCraftsman; from: Asked }
  | { action: 'release'; fromCraftsmanId: string }
  | { action: 'cancel'; reason: string; from: Asked }
  | { action: 'finish' }

/** A request for a craftsman. `isOffline` says that it could not be read the last time. */
export function ServicePanel({ service, isOffline, onClose }: { service: AdminService; isOffline: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const now = useNow()
  const { short } = useWhen()
  const nameOf = useRequestName()
  const client = useSupabase()
  const alert = useAlertOf()?.(service)
  const alertText = useAlertText()
  const [asked, setAsked] = useState<Asked | null>(null)
  const { id, status, craftsman, quote } = service
  const actions = (ACTIONS[status] ?? []).filter((action) => action !== 'release' || !isPast(service, now))
  const isOver = actions.length === 0
  // A craftsman may have taken it, or written a price, while the admin was on the phone.
  const asking = asked && asked.status === status && asked.craftsmanId === (craftsman?.id ?? null) ? asked : null

  const doneText = (done: Step) => {
    if (done.action === 'assign') return t('admin.craft.assigned', { craftsman: `\u2068${done.craftsman.name}\u2069` })
    if (done.action === 'release') return t('admin.craft.released')
    return t(done.action === 'cancel' ? 'admin.craft.cancelled' : 'admin.craft.closed')
  }
  const step = useChange(
    ADMIN_ORDERS_KEY,
    (next: Step) => {
      switch (next.action) {
        case 'assign':
          return assignService(client, { id, craftsmanId: next.craftsman.id, fromCraftsmanId: next.from.craftsmanId })
        case 'release':
          return releaseService(client, id, next.fromCraftsmanId)
        case 'cancel':
          return adminCancelService(client, { id, reason: next.reason, fromStatus: next.from.status, fromCraftsmanId: next.from.craftsmanId })
        case 'finish':
          return completeService(client, id)
      }
    },
    // Said here and not with the answer, which would never come if the admin leaves the page before.
    { onDone: (done) => toast.success(doneText(done)) },
  )
  const send = (next: Step) =>
    step.mutate(next, {
      onSuccess: () => setAsked(null),
      onError(error) {
        const code = error instanceof AppError ? error.code : 'unknown'
        // The same question can be answered again, with another craftsman or when the connection is back.
        if (code !== 'network' && code !== 'craftsman_not_available') setAsked(null)
      },
    })
  const close = () => setAsked(null)
  const pending = step.isPending
  // Somebody else was faster: a craftsman, the customer or another admin. What the admin does themselves is no surprise.
  const isOutdated = asked !== null && !asking && !pending
  useEffect(() => {
    if (!isOutdated) return
    toast.error(t('errors.request_changed'))
    setAsked(null)
  }, [isOutdated, t])

  const problem = <ProblemBox key="problem" service={service} />
  const history = <ServiceHistory key="history" events={service.events} />
  const customer = <CustomerBox key="customer" service={service} />
  const who = craftsman && <CraftsmanBox key="craftsman" craftsman={craftsman} />
  // Who has to be called comes first while something can be done, and afterwards what it was about.
  const boxes = isOver
    ? [problem, history, quote && <MoneyBox key="money" quote={quote} isDone={status === 'completed'} />, who, <Feedback key="feedback" service={service} />, customer]
    : [quote && <PriceBox key="price" quote={quote} />, who, customer, problem, history]
  return (
    <Detail
      title={nameOf(service)}
      pageSubtitle={short(service, now)}
      // The header of a phone has no room for how long nobody took it.
      badge={<OrderBadge work={service} alert={alert && (isWide || 'day' in alert) ? alert : null} />}
      footer={
        !isOver && (
          <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
            {actions.map((action, index) => (
              <ActionButton key={action} action={action} isFirst={index === 0} onPress={() => setAsked({ action, status, craftsmanId: craftsman?.id ?? null })} />
            ))}
          </div>
        )
      }
      onClose={onClose}
    >
      {/* A wide screen says it above the list. */}
      {isOffline && !isWide && <OfflineNotice />}
      {alert && 'kind' in alert && alert.kind in HINTS && (
        <Notice tone="warning">
          {/* This one begins with the same words. */}
          {alert.kind !== 'timePassed' && `${alertText(alert)}. `}
          {t(HINTS[alert.kind as keyof typeof HINTS])}
        </Notice>
      )}
      {status === 'quoted' && <Notice tone="info">{t('admin.craft.quotedHint')}</Notice>}
      {isWide ? <Columns>{boxes}</Columns> : boxes}

      {(asking?.action === 'assign' || asking?.action === 'move') && (
        <CraftsmanSheet service={service} pending={pending} onAnswer={(chosen) => send({ action: 'assign', craftsman: chosen, from: asking })} onClose={close} />
      )}
      {asking?.action === 'cancel' && (
        <ReasonSheet
          title={t('admin.craft.cancelTitle')}
          hint={t('admin.craft.cancelBody')}
          confirmLabel={t('admin.craft.cancel')}
          reasons={REASONS.map((reason) => t(reason))}
          first={t(REASONS[status === 'pending' ? 0 : 1])}
          pending={pending}
          onAnswer={(reason) => send({ action: 'cancel', reason, from: asking })}
          onClose={close}
        />
      )}
      <ConfirmSheet
        open={asking?.action === 'release'}
        onOpenChange={close}
        title={t('admin.craft.releaseTitle', { craftsman: `\u2068${craftsman?.name ?? ''}\u2069` })}
        hint={t('admin.craft.releaseBody')}
        confirmLabel={t('admin.craft.release')}
        cancelLabel={t('common.back')}
        pending={pending}
        onConfirm={() => asking?.craftsmanId && send({ action: 'release', fromCraftsmanId: asking.craftsmanId })}
      />
      <ConfirmSheet
        open={asking?.action === 'finish'}
        onOpenChange={close}
        title={t('admin.craft.finishTitle')}
        hint={t('admin.craft.finishBody', { price: formatPrice(quote?.cents ?? 0, locale) })}
        confirmLabel={t('admin.craft.finishConfirm')}
        cancelLabel={t('common.back')}
        pending={pending}
        onConfirm={() => send({ action: 'finish' })}
      />
    </Detail>
  )
}
