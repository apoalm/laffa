import { zodResolver } from '@hookform/resolvers/zod'
import { ADMIN_MONEY_KEY, ADMIN_ORDERS_KEY, type Complaint, complaintQuery, COMPLAINTS_KEY, openComplaintsQuery, type OrderComplaint, resolveComplaint, WALLET_KEY } from '@laffa/api'
import { AppError, complaintAnswerSchema, formatDateTime, formatPrice, nameIn, parsePrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { Notice } from '@laffa/ui/components/notice'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useRouter } from '@tanstack/react-router'
import { type ReactNode, useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { Detail, DetailPart, Facts } from '../../dashboard/detail'
import { SwitchRow } from '../../dashboard/form-parts'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { PersonBox } from '../../orders/person-box'
import { ItemLine } from '../../orders/item-line'
import { storeName } from '../../orders/route-text'
import { CustomerLink } from '../customers/customer-link'
import { OrderBadge } from '../orders/order-badge'
import { useLimits } from '../orders/use-open-orders'
import { PrivatePhoto } from '../../../components/photo'
import { type ComplaintTab, STATUS_LOOKS } from './complaint-look'
import { JobBox, JobPeople } from './job-parts'

type Schema = ReturnType<typeof complaintAnswerSchema>
type Values = z.input<Schema>
type Answer = z.output<Schema> & { accept: boolean }

function Story({ complaint }: { complaint: Complaint }) {
  const { t } = useTranslation()
  return (
    <Box>
      <h3 className="text-hint font-semibold text-muted-foreground">{t('admin.complaints.what')}</h3>
      <p className="whitespace-pre-line wrap-anywhere">
        <bdi>{complaint.description}</bdi>
      </p>
      {complaint.photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-3 lg:max-w-md">
          {complaint.photos.map((path, index) => (
            <PrivatePhoto
              key={path}
              path={path}
              label=""
              openLabel={t('admin.complaints.openPhoto', { index: index + 1 })}
              className="h-24 object-cover"
            />
          ))}
        </div>
      )}
    </Box>
  )
}

/** Who wrote it, and the store that it is about. */
function People({ complaint }: { complaint: OrderComplaint }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: settings } = useLimits()
  const { reporter, order, isByDriver, failedBefore } = complaint
  const store = storeName(locale, complaint)
  const isRisky = settings && failedBefore >= settings.failed_orders_alert
  const call = (key: 'admin.orders.callFor' | 'driver.orders.callCustomer') => reporter.phone && { phone: reporter.phone, label: t(key, { name: reporter.name }) }
  return (
    <Columns>
      {isByDriver ? (
        <PersonBox role={t('admin.orders.driver')} name={reporter.name} call={call('admin.orders.callFor') || null}>
          <p className="text-small text-muted-foreground">{t('admin.complaints.driverPaid', { amount: formatPrice(order.itemsCents, locale) })}</p>
        </PersonBox>
      ) : (
        <PersonBox role={t('admin.orders.customer')} name={reporter.name} call={call('driver.orders.callCustomer') || null}>
          <p className="text-small text-muted-foreground">{nameIn(locale, order.center)}</p>
          {isRisky && (
            <Badge variant="soldout" className="mt-1">
              {t('admin.orders.failedBefore', { count: failedBefore })}
            </Badge>
          )}
          <p>
            <CustomerLink id={reporter.id} />
          </p>
        </PersonBox>
      )}
      <PersonBox role={t('admin.orders.store')} name={store} call={{ phone: order.store.phone, label: t('driver.orders.callStore', { name: store }) }}>
        <p className="text-small text-muted-foreground wrap-anywhere">
          {isByDriver ? t(order.isReturned ? 'admin.complaints.returned' : 'admin.complaints.notReturned') : <bdi>{order.store.address}</bdi>}
        </p>
      </PersonBox>
    </Columns>
  )
}

function OrderBox({ complaint }: { complaint: OrderComplaint }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { order, isByDriver, couponCents } = complaint
  const offerCents = order.items.reduce((cents, item) => cents + item.totalCents, 0) - order.itemsCents
  const lines = [
    [t('merchant.orders.orderDiscount'), offerCents > 0 && `−${formatPrice(offerCents, locale)}`],
    [t('admin.complaints.coupon'), couponCents > 0 && `−${formatPrice(couponCents, locale)}`],
    [t('admin.orders.deliveryFee'), formatPrice(order.feeCents, locale)],
  ] as const
  return (
    <Box>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-extrabold">
          {t('merchant.orders.order')} <bdi>#{complaint.orderNumber}</bdi>
        </h3>
        <OrderBadge work={{ kind: 'order', status: order.status }} />
        <Link
          to="/admin/orders/$orderId"
          params={{ orderId: order.id }}
          search={{ tab: 'done' }}
          className="ms-auto rounded-lg text-small font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('admin.complaints.openOrder')}
        </Link>
      </div>
      {!isByDriver && (
        <>
          <dl className="mt-2 flex justify-between gap-4 border-b border-sand-200 py-2.5">
            <dt className="text-muted-foreground">{t('admin.complaints.customerPaid')}</dt>
            <dd className="font-semibold">{formatPrice(complaint.paidCents, locale)}</dd>
          </dl>
          <ul className="divide-y divide-sand-200">
            {order.items.map((item) => (
              <ItemLine key={item.id} item={item} />
            ))}
          </ul>
          <dl className="divide-y divide-sand-200 border-t border-sand-200">
            {lines.map(
              ([name, amount]) =>
                amount && (
                  <div key={name} className="flex justify-between gap-4 py-2.5 last:pb-0">
                    <dt className="text-muted-foreground">{name}</dt>
                    <dd className="shrink-0 font-semibold">{amount}</dd>
                  </div>
                ),
            )}
          </dl>
        </>
      )}
    </Box>
  )
}

/** What Laffa said, and what it moved. */
function Answered({ complaint }: { complaint: Complaint }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const order = complaint.about === 'order' ? complaint : null
  const amount = order !== null && order.refundedCents > 0 && formatPrice(order.refundedCents, locale)
  const by = [complaint.byName && t('admin.complaints.by', { name: `\u2068${complaint.byName}\u2069` }), complaint.resolvedAt && formatDateTime(complaint.resolvedAt, locale)]
  return (
    <>
      <div className="rounded-xl bg-teal-50 p-4">
        <h3 className="text-hint font-semibold text-teal-700">{t('driver.orders.answer')}</h3>
        <p className="whitespace-pre-line wrap-anywhere">
          <bdi>{complaint.answer}</bdi>
        </p>
        <p className="mt-1 text-hint text-muted-foreground">{by.filter(Boolean).join(' · ')}</p>
      </div>
      <Facts
        facts={[
          [order?.isByDriver ? t('driver.orders.laffaRepays') : t('admin.complaints.refunded'), amount],
          [t('admin.complaints.charged'), order?.isChargedToStore && amount],
        ]}
      />
    </>
  )
}

type PanelProps = { complaint: Complaint; onClose(): void }

/** The frame of a complaint, whether it waits or not. */
function Frame({ complaint, footer, children, onClose }: PanelProps & { footer?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <Detail
      title={t(`admin.complaints.kind.${complaint.kind}`)}
      badge={<Badge variant={STATUS_LOOKS[complaint.status]}>{t(`admin.complaints.state.${complaint.status}`)}</Badge>}
      footer={footer}
      onClose={onClose}
    >
      <Story complaint={complaint} />
      {complaint.about === 'service' ? (
        <>
          <JobPeople complaint={complaint} />
          <JobBox complaint={complaint} />
        </>
      ) : (
        <>
          <People complaint={complaint} />
          <OrderBox complaint={complaint} />
        </>
      )}
      {children}
    </Detail>
  )
}

/** What an answer can move. A job was paid in cash outside Laffa, so nothing. */
function moneyOf(complaint: Complaint) {
  if (complaint.about === 'service') return { isByDriver: false, isReturned: false, itemsCents: 0, maxRefundCents: 0, givenCents: 0, number: complaint.number }
  const { isByDriver, order, maxRefundCents, paidCents, orderNumber } = complaint
  return { isByDriver, isReturned: order.isReturned, itemsCents: order.itemsCents, maxRefundCents, givenCents: paidCents - maxRefundCents, number: orderNumber }
}
const ANSWERS = { customer: 'admin.complaints.answerCustomer', driver: 'admin.complaints.answerDriver', craftsman: 'admin.complaints.answerCraftsman' } as const

function Waiting({ complaint, onClose }: PanelProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const formId = useId()
  const [rejection, setRejection] = useState<string | null>(null)
  const { isByDriver, isReturned, itemsCents, maxRefundCents, givenCents, number } = moneyOf(complaint)
  const canRepay = isByDriver && !isReturned && itemsCents > 0
  const { control, register, setValue, getValues, trigger, handleSubmit, formState } = useForm<Values, unknown, z.output<Schema>>({
    resolver: zodResolver(complaintAnswerSchema({ isByDriver, canRepay, itemsCents, maxRefundCents })),
    defaultValues: { answer: '', refund: '', isRepaid: false, isCharged: false },
  })
  const { errors } = formState
  const [refund, isRepaid, isCharged] = useWatch({ control, name: ['refund', 'isRepaid', 'isCharged'] })
  const cents = isByDriver ? (canRepay && isRepaid ? itemsCents : 0) : (parsePrice(refund) ?? 0)
  const amount = formatPrice(cents, locale)
  const unsaved = useUnsaved(formState.isDirty)

  const send = useMutation({
    mutationFn: ({ accept, ...answer }: Answer) => resolveComplaint(client, { id: complaint.id, accept, ...answer }),
    async onSuccess() {
      toast.success(t('admin.complaints.answered'))
      const { queryKey } = openComplaintsQuery(client)
      const waiting = queryClient.getQueryData(queryKey) ?? []
      const index = waiting.findIndex(({ id }) => id === complaint.id)
      const others = waiting.filter(({ id }) => id !== complaint.id)
      queryClient.setQueryData(queryKey, others)
      // The admin may have gone on already, and then nothing may move them.
      if (router.matchRoute({ to: '/admin/complaints/$complaintId', params: { complaintId: complaint.id } })) {
        unsaved.release()
        const next = isWide ? (others[Math.max(index, 0)] ?? others[0]) : undefined
        await (next
          ? navigate({ to: '/admin/complaints/$complaintId', params: { complaintId: next.id }, search: { tab: 'open' }, replace: true })
          : navigate({ to: '/admin/complaints', search: { tab: 'open' }, replace: true }))
      }
    },
    onError(error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      toast.error(t(`errors.${code}`))
      if (code !== 'network') setRejection(null)
    },
    onSettled: () => {
      for (const queryKey of [COMPLAINTS_KEY, WALLET_KEY, ADMIN_MONEY_KEY, ADMIN_ORDERS_KEY]) void queryClient.invalidateQueries({ queryKey })
    },
  })
  const accept = handleSubmit((answer) => send.mutate({ accept: true, ...answer }))
  // Whatever amount is written, a refusal gives nothing. So only the words have to be right, and the amount stays for an admin who goes back.
  const reject = async () => {
    if (await trigger('answer', { shouldFocus: true })) setRejection(getValues('answer').trim())
  }

  const charge = cents > 0 && (
    <SwitchRow
      label={t('admin.complaints.charge')}
      hint={t('admin.complaints.chargeHint', { number: `\u2066#${number}\u2069` })}
      checked={isCharged}
      onChange={(next) => setValue('isCharged', next, { shouldDirty: true })}
    />
  )

  return (
    <Frame
      complaint={complaint}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
          <Button type="submit" form={formId} loading={send.isPending && rejection === null} className="lg:flex-1">
            {cents === 0 ? t('admin.complaints.send') : t(isByDriver ? 'admin.complaints.sendRepay' : 'admin.complaints.sendRefund', { amount })}
          </Button>
          <Button type="button" variant="outline" disabled={send.isPending} onClick={() => void reject()} className="lg:flex-1">
            {t('admin.complaints.reject')}
          </Button>
        </div>
      }
    >
      <DetailPart>
        <form
          id={formId}
          method="post"
          noValidate
          className="flex flex-col gap-4 [&_input]:scroll-mb-40 [&_textarea]:scroll-mb-40"
          onSubmit={(event) => {
            event.preventDefault()
            if (!send.isPending) void accept(event)
          }}
        >
          <Field label={t(ANSWERS[complaint.role])} hint={complaint.about === 'service' ? t('admin.complaints.noMoney') : undefined} error={fieldError(errors.answer)}>
            <Textarea dir="auto" {...register('answer')} readOnly={send.isPending} />
          </Field>
          {!isByDriver && maxRefundCents > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              <Field
                label={t('admin.complaints.refund')}
                optionalLabel={t('common.optional')}
                hint={
                  givenCents > 0
                    ? t('admin.complaints.refundLeft', { amount: formatPrice(maxRefundCents, locale), before: formatPrice(givenCents, locale) })
                    : t('admin.complaints.refundMax', { amount: formatPrice(maxRefundCents, locale) })
                }
                error={fieldError(errors.refund)}
              >
                <UnitInput unit={t('common.currency')} {...register('refund')} readOnly={send.isPending} />
              </Field>
              {charge}
            </div>
          )}
          {isByDriver && isReturned && (
            <Notice tone="warning">
              <p>{t('admin.complaints.storeConfirmed')}</p>
              <Link
                to="/admin/money/wallets/$profileId"
                params={{ profileId: complaint.reporter.id }}
                className="font-extrabold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {t('admin.complaints.driverWallet')}
              </Link>
            </Notice>
          )}
          {canRepay && (
            <div className="-my-3">
              <SwitchRow
                label={t('admin.complaints.repay', { amount: formatPrice(itemsCents, locale) })}
                hint={t('admin.complaints.repayHint')}
                checked={isRepaid}
                onChange={(next) => setValue('isRepaid', next, { shouldDirty: true })}
              />
              {charge}
            </div>
          )}
        </form>
      </DetailPart>
      <ConfirmSheet
        open={rejection !== null}
        onOpenChange={() => setRejection(null)}
        title={t('admin.complaints.rejectTitle')}
        hint={t('admin.complaints.rejectBody')}
        confirmLabel={t('admin.complaints.reject')}
        cancelLabel={t('common.back')}
        danger
        pending={send.isPending}
        onConfirm={() => rejection !== null && send.mutate({ accept: false, answer: rejection, refundCents: 0, chargeStore: false })}
      />
      {unsaved.sheet}
    </Frame>
  )
}

/** The complaint that is open in the list. */
export function ComplaintDetail({ id, tab }: { id: string; tab: ComplaintTab }) {
  const navigate = useNavigate()
  const { data: complaint, error, isFetching, refetch } = useQuery(complaintQuery(useSupabase(), id))
  const close = () => void navigate({ to: '/admin/complaints', search: { tab } })
  if (complaint?.status === 'open') return <Waiting complaint={complaint} onClose={close} />
  if (complaint) {
    return (
      <Frame complaint={complaint} onClose={close}>
        <Answered complaint={complaint} />
      </Frame>
    )
  }
  return (
    <Detail onClose={close}>
      {error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />}
    </Detail>
  )
}
