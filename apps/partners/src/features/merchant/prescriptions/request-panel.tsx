import { ORDERS_KEY, type PrescriptionRequest, quotedCents, quotePrescription, rejectPrescription } from '@laffa/api'
import { formatPrice, nameIn, type PrescriptionQuote } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { ChatWriter } from '@laffa/web-core/components/prescription-chat'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Banknote, Clock, MessageSquareText, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { Detail, Facts } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { Box } from '../../orders/box'
import { ChatDetail, type ChatView, useIsBeside } from '../../orders/chat-detail'
import { PrescriptionRow, SmallPrescription } from '../../orders/prescription-box'
import { ReasonSheet } from '../../orders/reason-sheet'
import { OrderAge } from '../orders/order-card'
import { requestState } from '../orders/order-state'
import { PharmacyChat } from './pharmacy-chat'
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
  const locale = useLocale()
  return {
    title: <Title number={request.number} />, badge: <Badge variant={look}>{text}</Badge>, action: <OrderAge order={request} now={now} />,
    // Each in its own direction: the name may be in another language than the page.
    subtitle: (
      <>
        <bdi>{request.customerName}</bdi> · {nameIn(locale, request.zone)}
      </>
    ),
  }
}

type PanelProps = { request: PrescriptionRequest; chat: ChatState; view: ChatView; onView(view: ChatView): void; /** The form of a phone stands over the chat, and nobody sees what comes. */ onCover(isCovered: boolean): void; onClose(): void }

/** The photos, to be read while something is written. They stay in sight over a long form. */
function Photos({ request }: { request: PrescriptionRequest }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3 rounded-xl bg-card lg:sticky lg:top-0 lg:z-10 lg:py-1">
      <SmallPrescription paths={request.photos} />
      <p className="min-w-0 text-small">
        <span className="block font-extrabold">{t('merchant.rx.photo')}</span>
        <span className="block text-hint text-muted-foreground">{t('merchant.rx.zoom')}</span>
      </p>
    </div>
  )
}

/** Who sent it, and why it ended. What they wrote is in the chat. */
function Sender({ request }: { request: PrescriptionRequest }) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <Facts
      facts={[
        [t('merchant.orders.customer'), <bdi key="customer">{request.customerName}</bdi>],
        [t('merchant.orders.zone'), nameIn(locale, request.zone)],
        [t('merchant.orders.failure.label'), request.reason && <bdi key="reason">{request.reason}</bdi>],
      ]}
    />
  )
}

/** Says no, as long as the customer has not accepted. */
function useDecline(request: PrescriptionRequest, onDone?: () => void) {
  const { t } = useTranslation()
  const client = useSupabase()
  const [isAsking, setIsAsking] = useState(false)
  const reject = useChange(ORDERS_KEY, (reason: string) => rejectPrescription(client, request.id, reason), {
    onDone() {
      setIsAsking(false)
      onDone?.()
    },
  })
  return {
    button: (
      <Button type="button" variant="outline" onClick={() => setIsAsking(true)} className="flex-1 text-danger">
        {t('merchant.rx.reject')}
      </Button>
    ),
    sheet: isAsking && (
      <ReasonSheet
        title={t('merchant.rx.rejectTitle')}
        hint={t('merchant.orders.rejectHint')}
        confirmLabel={t('merchant.rx.rejectConfirm')}
        reasons={REASONS.map((reason) => t(`merchant.rx.reasons.${reason}`))}
        pending={reject.isPending}
        onAnswer={(reason) => reject.mutate(reason)}
        onClose={() => setIsAsking(false)}
      />
    ),
  }
}

/**
 * The chat and the form for a quote: beside each other in a wide panel, and one after the other on a phone.
 * Both widths have the same form, so nothing that was written is lost between them.
 */
function QuoteWriter({ request, chat, view, onView, onCover, onClose, onStop }: PanelProps & { /** Ends a correction without sending it. */ onStop?(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const isWide = useIsWide()
  const isBeside = useIsBeside()
  const frame = useFrame(request)
  const quote = useQuoteForm(request)
  const { cents, isTooBig } = useQuoteTotal(quote)
  const isCorrection = onStop !== undefined
  // A phone shows the chat first, unless somebody was writing already.
  const [isWriting, setIsWriting] = useState(isCorrection || hasDraft(request.id))
  // Turning the device does not hide what was written on the wide side of it.
  if (isBeside && !isWriting && quote.form.formState.isDirty) setIsWriting(true)
  const isCovered = !isBeside && isWriting
  useEffect(() => {
    onCover(isCovered)
    return () => onCover(false)
  }, [isCovered, onCover])
  const decline = useDecline(request, quote.forget)
  // On a phone the form hides the chat: what comes meanwhile was not seen.
  const [lastSeen, setLastSeen] = useState(chat.seen)
  if (!isCovered && chat.seen !== lastSeen) setLastSeen(chat.seen)

  // By then the request has been read again, and something else may stand in the place of this form.
  const send = useChange(ORDERS_KEY, (values: PrescriptionQuote) => quotePrescription(client, request.id, values, quote.from, lastSeen), {
    onDone() {
      quote.forget()
      toast.success(t('merchant.rx.sent'))
      onStop?.()
    },
  })
  const submit = quote.form.handleSubmit((values) => send.mutate(values))

  /** What was written for a correction is given up with it. Leaving the page keeps it. */
  const stop = onStop && (() => {
    quote.forget()
    onStop()
  })
  /** Back to the chat, for a look. What was written waits. */
  const leave = onStop ?? (() => setIsWriting(false))
  const sendButton = (
    <Button type="button" loading={send.isPending} disabled={isTooBig || cents === 0} onClick={() => void submit()} className="flex-1">
      {t('merchant.rx.send', { price: formatPrice(cents, locale) })}
    </Button>
  )
  const fields = (
    <div className="flex flex-col gap-3">
      <QuoteFields quote={quote} />
      <PayBox cents={cents} />
    </div>
  )
  if (isCovered) {
    return (
      <Detail
        title={t('merchant.rx.quote')}
        pageSubtitle={frame.title}
        badge={<SmallPrescription paths={request.photos} />}
        onClose={leave}
        footer={
          <div className="flex gap-3">
            {sendButton}
            {/* A phone has an arrow for it. */}
            {isWide && (
              <Button type="button" variant="outline" onClick={leave}>
                {t('common.back')}
              </Button>
            )}
          </div>
        }
      >
        {request.unread > 0 && (
          <button
            type="button"
            onClick={() => setIsWriting(false)}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-yellow-100 px-4 py-2 text-start text-small font-semibold text-yellow-900 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <MessageSquareText aria-hidden className="size-5 shrink-0" />
            {t('merchant.rx.chat.whileWriting')}
          </button>
        )}
        {fields}
      </Detail>
    )
  }
  return (
    <>
      <ChatDetail
        {...frame}
        view={view}
        onView={onView}
        unread={request.unread}
        talk={<PharmacyChat chat={chat} customerName={request.customerName} />}
        writer={<ChatWriter state={chat} label={t('merchant.rx.chat.write')} />}
        chatActions={
          <div className="flex gap-2">
            <Button type="button" onClick={() => setIsWriting(true)} className="flex-2 px-3">
              <Banknote aria-hidden />
              {t('merchant.rx.write')}
            </Button>
            {!isCorrection && decline.button}
          </div>
        }
        details={
          isBeside ? (
            <>
              <Photos request={request} />
              {fields}
            </>
          ) : (
            <>
              <PrescriptionRow paths={request.photos} />
              <Sender request={request} />
            </>
          )
        }
        footer={
          isBeside && (
            <div className="flex flex-wrap gap-3">
              {sendButton}
              {isCorrection ? (
                <Button type="button" variant="outline" onClick={stop} className="flex-1">
                  {t('common.back')}
                </Button>
              ) : (
                decline.button
              )}
            </div>
          )
        }
        onClose={onClose}
      />
      {decline.sheet}
    </>
  )
}

/** After the quote it is up to the customer, who may ask for something else. */
function RequestView({ request, chat, view, onView, onClose, onCorrect }: PanelProps & { onCorrect(): void }) {
  const { t } = useTranslation()
  const frame = useFrame(request)
  const isWaiting = request.status === 'quoted'
  const decline = useDecline(request)
  const now = useNow()
  // The talk may go on after the price ran out, and then only a new one helps.
  const isOver = isWaiting && request.expiresAt !== null && Date.parse(request.expiresAt) <= now
  const correct = (
    <Button type="button" variant={isOver ? 'default' : 'outline'} block onClick={onCorrect}>
      <Pencil aria-hidden />
      {t('merchant.rx.edit')}
    </Button>
  )
  return (
    <>
      <ChatDetail
        {...frame}
        view={view}
        onView={onView}
        unread={request.unread}
        notices={isWaiting && <Notice tone="info" icon={Clock}>{t('merchant.rx.chat.wait')}</Notice>}
        talk={<PharmacyChat chat={chat} customerName={request.customerName} quoteActions={() => correct} />}
        writer={<ChatWriter state={chat} label={t('merchant.rx.chat.write')} />}
        chatActions={isOver && correct}
        details={
          <>
            {isWaiting && <PayBox cents={quotedCents(request.items)} />}
            <PrescriptionRow paths={request.photos} />
            <Box>
              <Sender request={request} />
            </Box>
          </>
        }
        footer={
          isWaiting && (
            <div className="flex gap-3">
              {isOver && correct}
              {decline.button}
            </div>
          )
        }
        onClose={onClose}
      />
      {decline.sheet}
    </>
  )
}

/** A prescription until it is an order. The order takes its place under the same link. */
export function RequestPanel(props: PanelProps) {
  const { request } = props
  const [isCorrecting, setIsCorrecting] = useState(() => request.status === 'quoted' && hasDraft(request.id))
  if (request.status === 'pending') return <QuoteWriter {...props} />
  if (request.status === 'quoted' && isCorrecting) {
    // Another device may have corrected it: that is another quote, and another form.
    return <QuoteWriter key={request.quotedAt} {...props} onStop={() => setIsCorrecting(false)} />
  }
  return <RequestView {...props} onCorrect={() => setIsCorrecting(true)} />
}
