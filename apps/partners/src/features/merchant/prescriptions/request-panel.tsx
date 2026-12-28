import { ORDERS_KEY, type PrescriptionRequest, quotedCents, quotePrescription, rejectPrescription } from '@laffa/api'
import { formatClock, formatNumber, formatPrice, nameIn, type PrescriptionQuote } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { Box } from '../../orders/box'
import { OrderNote } from '../../orders/order-note'
import { PrescriptionBox, PrescriptionPhotos, SmallPrescription } from '../../orders/prescription-box'
import { ReasonSheet } from '../../orders/reason-sheet'
import { OrderAge } from '../orders/order-card'
import { requestState } from '../orders/order-state'
import { useReception } from '../reception/reception'
import { QuoteFields, useQuoteTotal } from './quote-form'
import { hasDraft, useQuoteForm } from './use-quote-form'

const REASONS = ['none', 'unclear', 'original'] as const

function PayBox({ cents }: { cents: number }) {
  const { t } = useTranslation()
  return (
    <div data-pay className="flex items-center justify-between gap-3 rounded-xl bg-navy-800 px-4 py-3 text-white">
      <div>
        <p className="font-extrabold">{t('merchant.orders.driverPays')}</p>
        <p className="text-hint">{t('merchant.rx.paysIf')}</p>
      </div>
      <p className="text-h3 text-yellow-300">{formatPrice(cents, useLocale())}</p>
    </div>
  )
}

/** What the customer got from the pharmacy. */
function SentQuote({ request: { items, pharmacistNote } }: { request: PrescriptionRequest }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Box>
      <h3 className="text-option font-extrabold">{t('merchant.rx.quote')}</h3>
      <ul className="divide-y divide-sand-200">
        {items.map((item) => (
          <li key={item.id} className="flex gap-3 py-2.5">
            <span className="min-w-8 shrink-0 font-extrabold">{item.unitCents === null ? '–' : `${formatNumber(item.pieces, locale)} ×`}</span>
            {item.unitCents === null ? (
              <span className="min-w-0 flex-1 text-muted-foreground wrap-anywhere">
                <s>
                  <bdi>{item.name}</bdi>
                </s>{' '}
                <Badge variant="closed">{t('merchant.rx.notAvailable')}</Badge>
              </span>
            ) : (
              <>
                <span className="min-w-0 flex-1 font-extrabold wrap-anywhere">
                  <bdi>{item.name}</bdi>
                </span>
                <span className="shrink-0 font-semibold">{formatPrice(item.pieces * item.unitCents, locale)}</span>
              </>
            )}
          </li>
        ))}
      </ul>
      {pharmacistNote && (
        <p className="border-t border-sand-200 pt-2.5 text-small wrap-anywhere">
          <span className="text-muted-foreground">{t('merchant.rx.customerNote')}:</span> <bdi>{pharmacistNote}</bdi>
        </p>
      )}
    </Box>
  )
}

const Title = ({ number }: { number: number }) => {
  const { t } = useTranslation()
  return (
    <>
      {t('merchant.rx.request')} <bdi>#{number}</bdi>
    </>
  )
}

function useFrame(request: PrescriptionRequest) {
  const { t } = useTranslation()
  const now = useNow()
  const { text, look } = requestState(t, request, now)
  return { title: <Title number={request.number} />, badge: <Badge variant={look}>{text}</Badge>, action: <OrderAge order={request} now={now} /> }
}

/** Who sent it, and what they wrote. */
function Sender({ request, children }: { request: PrescriptionRequest; children?: ReactNode }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <>
      {request.note && <OrderNote text={request.note} />}
      <Facts
        facts={[
          [t('merchant.orders.customer'), <bdi key="customer">{request.customerName}</bdi>],
          [t('merchant.orders.zone'), nameIn(locale, request.zone)],
        ]}
      />
      {children}
    </>
  )
}

type WriterProps = { request: PrescriptionRequest; onClose(): void; /** Ends a correction without sending it. */ onStop?(): void }

/**
 * The prescription and the form for its quote: beside each other in a wide panel, and one after the other on a phone.
 * Both widths have the same form, so nothing that was written is lost between them.
 */
function QuoteWriter({ request, onClose, onStop }: WriterProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const navigate = useNavigate()
  const router = useRouter()
  const isWide = useIsWide()
  const { newOrders } = useReception()
  const frame = useFrame(request)
  const quote = useQuoteForm(request)
  const { cents, isTooBig } = useQuoteTotal(quote)
  const isCorrection = onStop !== undefined
  // A phone shows the prescription first, unless somebody was writing already.
  const [isWriting, setIsWriting] = useState(isCorrection || hasDraft(request.id))
  const [isRejecting, setIsRejecting] = useState(false)

  function next() {
    // The answer took long, and they are somewhere else by now.
    if (!router.state.location.pathname.endsWith(`/orders/${request.id}`)) return
    const other = newOrders.find(({ id }) => id !== request.id)
    void (isWide && other
      ? navigate({ to: '/merchant/orders/$orderId', params: { orderId: other.id }, search: { tab: 'new' }, replace: true })
      : navigate({ to: '/merchant/orders', search: { tab: 'new' }, replace: true }))
  }
  // By then the request has been read again, and something else may stand in the place of this form.
  const send = useChange(ORDERS_KEY, (values: PrescriptionQuote) => quotePrescription(client, request.id, values, quote.from), {
    onDone() {
      quote.forget()
      toast.success(t('merchant.rx.sent'))
      if (onStop) onStop()
      else next()
    },
  })
  const reject = useChange(ORDERS_KEY, (reason: string) => rejectPrescription(client, request.id, reason), {
    onDone() {
      quote.forget()
      next()
    },
  })
  const submit = quote.form.handleSubmit((values) => send.mutate(values))

  /** What was written for a correction is given up with it. Leaving the page keeps it. */
  const stop = onStop && (() => {
    quote.forget()
    onStop()
  })

  const isLook = isWide || !isWriting
  const isForm = isWide || isWriting
  const sendButton = (
    <Button type="button" loading={send.isPending} disabled={isTooBig || cents === 0} onClick={() => void submit()} className="flex-1">
      {t('merchant.rx.send', { price: formatPrice(cents, locale) })}
    </Button>
  )
  const rejectButton = (
    <Button type="button" variant="outline" onClick={() => setIsRejecting(true)} className="flex-1 text-danger">
      {t('merchant.rx.reject')}
    </Button>
  )
  const backButton = (
    <Button type="button" variant="outline" onClick={stop} className="flex-1">
      {t('common.back')}
    </Button>
  )
  return (
    <Detail
      {...frame}
      {...(!isLook && { title: t('merchant.rx.quote'), badge: <SmallPrescription paths={request.photos} /> })}
      onClose={isLook ? onClose : (stop ?? (() => setIsWriting(false)))}
      footer={
        <div className="flex flex-wrap gap-3">
          {isForm ? (
            sendButton
          ) : (
            <Button type="button" block onClick={() => setIsWriting(true)}>
              {t('merchant.rx.write')}
            </Button>
          )}
          {isLook && (isCorrection ? backButton : rejectButton)}
        </div>
      }
    >
      <div className="@container shrink-0">
        <div className="grid gap-4 @lg:grid-cols-2 @lg:items-start">
          {isLook && (
            <div className="flex min-w-0 flex-col gap-3">
              <PrescriptionPhotos paths={request.photos} />
              <Sender request={request} />
            </div>
          )}
          {/* It stays while the prescription is looked at, or a phone would lose what was written. */}
          <div hidden={!isForm} className="min-w-0">
            <div className="flex flex-col gap-3">
              <QuoteFields quote={quote} />
              <PayBox cents={cents} />
            </div>
          </div>
        </div>
      </div>
      {isRejecting && (
        <ReasonSheet
          title={t('merchant.rx.rejectTitle')}
          hint={t('merchant.orders.rejectHint')}
          confirmLabel={t('merchant.rx.rejectConfirm')}
          reasons={REASONS.map((reason) => t(`merchant.rx.reasons.${reason}`))}
          pending={reject.isPending}
          onAnswer={(reason) => reject.mutate(reason)}
          onClose={() => setIsRejecting(false)}
        />
      )}
    </Detail>
  )
}

/** After the quote it is up to the customer. */
function RequestView({ request, onClose, onCorrect }: { request: PrescriptionRequest; onClose(): void; onCorrect(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const frame = useFrame(request)
  const isWaiting = request.status === 'quoted'
  return (
    <Detail
      {...frame}
      footer={
        isWaiting && (
          <Button type="button" variant="outline" block onClick={onCorrect}>
            <Pencil aria-hidden />
            {t('merchant.rx.edit')}
          </Button>
        )
      }
      onClose={onClose}
    >
      {isWaiting && request.quotedAt && request.expiresAt && (
        <Notice tone="info">{t('merchant.rx.waiting', { sent: formatClock(request.quotedAt, locale), until: formatClock(request.expiresAt, locale) })}</Notice>
      )}
      {request.items.length > 0 && <SentQuote request={request} />}
      {isWaiting && <PayBox cents={quotedCents(request.items)} />}
      <PrescriptionBox paths={request.photos} />
      <Sender request={request}>{request.reason && <Facts facts={[[t('merchant.orders.failure.label'), <bdi key="reason">{request.reason}</bdi>]]} />}</Sender>
    </Detail>
  )
}

/** A prescription until it is an order. The order takes its place under the same link. */
export function RequestPanel({ request, onClose }: { request: PrescriptionRequest; onClose(): void }) {
  const [isCorrecting, setIsCorrecting] = useState(() => request.status === 'quoted' && hasDraft(request.id))
  if (request.status === 'pending') return <QuoteWriter request={request} onClose={onClose} />
  if (request.status === 'quoted' && isCorrecting) {
    // Another device may have corrected it: that is another quote, and another form.
    return <QuoteWriter key={request.quotedAt} request={request} onClose={onClose} onStop={() => setIsCorrecting(false)} />
  }
  return <RequestView request={request} onClose={onClose} onCorrect={() => setIsCorrecting(true)} />
}
