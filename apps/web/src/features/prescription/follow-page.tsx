import { cancelPrescription, MY_ORDERS_KEY, type MyPrescription, statusOf } from '@laffa/api'
import { formatClock, opensText } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { Sheet } from '@laffa/ui/components/sheet'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Ban, Banknote, Clock, FileText, MessageSquareText, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { PushAsk } from '../../components/push-ask'
import { useTownShop } from '../browse/use-town-shop'
import { StatusHead } from '../orders/order-head'
import { useLiveOrders } from '../orders/use-live-orders'
import { useNow } from '../shell/use-now'
import { ChatPage, type ChatView } from './chat-page'
import { ConfirmOrder, useOrderToConfirm } from './confirm-order'
import { PrescriptionTimeline, SentCard } from './request-cards'
import { SendAgainLink } from './send-again'

type FollowProps = { prescription: MyPrescription; userId: string; chat: ChatState; view: ChatView; onView(view: ChatView): void }
type PartProps = Omit<FollowProps, 'userId'>

/** When a pharmacy that is closed opens again. */
function useOpens(prescription: MyPrescription): string | null {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const store = useTownShop().stores?.find(({ id }) => id === prescription.storeId)
  if (!store) return null
  const status = statusOf(store, now)
  return status.state === 'open' ? null : opensText(t, status, now, locale) || null
}

/** The pharmacy has it, and the customer may still take it back. */
function Reviewing({ prescription, chat, view, onView }: PartProps) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const opens = useOpens(prescription)
  const [isAsking, setIsAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => cancelPrescription(client, prescription.id),
    // Also after a failure: the pharmacy may have been faster. The question stays until the page shows what became of it.
    async onSettled() {
      await queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      setIsAsking(false)
    },
  })
  const isTalking = chat.chat?.entries.some((entry) => entry.kind === 'message' && entry.by === 'pharmacy')
  const look = isTalking
    ? { icon: MessageSquareText, title: t('rx.chat.talking'), body: t('rx.chat.talkingBody') }
    : { icon: FileText, title: t('rx.follow.reviewing'), body: t('rx.chat.reviewingBody') }
  return (
    <>
      <ChatPage
        order={prescription}
        isLive
        chat={chat}
        view={view}
        onView={onView}
        head={<StatusHead tone="teal" {...look} />}
        compactHead={<StatusHead tone="teal" {...look} isCompact />}
        ask={<PushAsk about="rx" isNarrow />}
        notice={opens && t('rx.follow.closed', { time: opens })}
        details={
          <>
            {cancel.isError && !cancel.isPending && <Problem error={cancel.error} />}
            <PrescriptionTimeline prescription={prescription} />
            <SentCard prescription={prescription} />
            <BottomBar className="gap-0">
              <Button type="button" variant="ghost" block onClick={() => setIsAsking(true)} className="text-danger">
                <X aria-hidden />
                {t('order.cancel')}
              </Button>
            </BottomBar>
          </>
        }
      />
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
    </>
  )
}

/** The pharmacy says what it costs. The customer accepts, asks for something else, or ends it. */
function Quoted({ prescription, userId, chat, view, onView }: FollowProps) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const now = useNow()
  const opens = useOpens(prescription)
  const order = useOrderToConfirm(prescription, userId)
  const { quote } = order
  const { quotedAt, expiresAt, closesAt } = prescription
  const [asking, setAsking] = useState<'confirm' | 'no' | null>(null)
  /** The quote that they were looking at, and whether another one took its place. */
  const [seenQuote, setSeenQuote] = useState(quotedAt)
  const isChanged = seenQuote !== quotedAt
  /** They chose to write in the place of closing it. */
  const goesToField = useRef(false)
  useEffect(() => {
    // Nobody accepts or turns down what they did not see. Their coupon stays for the next look.
    if (isChanged) setAsking(null)
  }, [isChanged])

  const isPriceOver = quote.isOver || (expiresAt !== null && Date.parse(expiresAt) <= now)
  // Without another word after the quote, the chat ended with it. The database may not have written it down yet.
  if (quote.isOver && closesAt !== null && closesAt === expiresAt) {
    return <Ended prescription={{ ...prescription, status: 'expired', closedAt: expiresAt }} chat={chat} view={view} onView={onView} />
  }
  const look = isPriceOver
    ? { tone: 'sand' as const, icon: Clock, title: t('rx.chat.quoteOver'), body: t('rx.chat.quoteOverHint') }
    : { tone: 'teal' as const, icon: Banknote, title: t('rx.step.waiting'), body: null }
  const ask = (what: 'confirm' | 'no') => {
    goesToField.current = false
    setSeenQuote(quotedAt)
    setAsking(what)
  }
  const noButton = (
    <Button type="button" variant="outline" block disabled={quote.isAccepting} loading={quote.isDeclining} onClick={() => ask('no')}>
      {t('rx.follow.decline')}
    </Button>
  )
  const close = () => setAsking(null)
  const problem = (isChanged || quote.problem === 'quote_changed') && <Problem error={null} text={t('rx.chat.changed')} />
  return (
    <>
      <ChatPage
        order={prescription}
        isLive
        chat={chat}
        view={view}
        onView={onView}
        head={<StatusHead {...look} />}
        // A quote speaks for itself.
        compactHead={isPriceOver && <StatusHead {...look} isCompact />}
        // The chat may still show the quote before this one.
        quoteActions={({ at }) =>
          at === quotedAt &&
          !isPriceOver &&
          !isWide && (
            <>
              {problem}
              {quote.problem && quote.problem !== 'quote_changed' && <Problem error={null} text={t(`errors.${quote.problem}`)} />}
              <Button type="button" block onClick={() => ask('confirm')}>
                {t('rx.chat.accept')}
              </Button>
              {noButton}
            </>
          )
        }
        notice={opens && t('rx.follow.closed', { time: opens })}
        details={
          <>
            {isWide && !isPriceOver && (
              <section
                aria-label={t('rx.chat.confirm')}
                className="flex flex-col gap-3"
                // Whoever goes on with the new price has seen the word about it.
                onChangeCapture={() => setSeenQuote(quotedAt)}
                onClickCapture={() => setSeenQuote(quotedAt)}
              >
                {problem}
                <ConfirmOrder order={order} />
                {noButton}
              </section>
            )}
            <PrescriptionTimeline prescription={prescription} />
            <SentCard prescription={prescription} />
          </>
        }
      />
      <Sheet open={asking === 'confirm' && !isWide && !isChanged && !isPriceOver} onOpenChange={close} title={t('rx.chat.confirm')} closeLabel={t('common.close')}>
        <ConfirmOrder order={order} />
      </Sheet>
      <Sheet open={asking === 'no' && !isChanged} onOpenChange={close} title={t('rx.chat.noTitle')} hint={t('rx.chat.noBody')} closeLabel={t('common.close')} nextFocus={() => (goesToField.current ? chat.field.current : null)}>
        <Button
          type="button"
          block
          onClick={() => {
            goesToField.current = true
            close()
            onView('chat')
          }}
        >
          {t('rx.chat.write')}
        </Button>
        <Button
          type="button"
          variant="outline"
          block
          onClick={() => {
            quote.decline()
            close()
          }}
          className="text-danger"
        >
          {t('rx.chat.noClose')}
        </Button>
      </Sheet>
    </>
  )
}

/** It is over, and nothing is paid. The photos may go on to another try. */
function Ended({ prescription, chat, view, onView }: PartProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { status, reason, closedAt, createdAt, quotedAt } = prescription
  const time = formatClock(closedAt ?? createdAt, locale)
  const said = reason && (locale === 'ar' ? `«${reason}»` : `“${reason}”`)
  const looks = {
    expired:
      quotedAt === null
        ? { tone: 'sand' as const, icon: Clock, title: t('rx.chat.abandoned'), body: t('rx.chat.abandonedBody') }
        : { tone: 'sand' as const, icon: Clock, title: t('rx.follow.expired'), body: t('rx.follow.expiredBody', { time }) },
    declined: { tone: 'sand', icon: Ban, title: t('rx.follow.declined'), body: t('rx.follow.declinedBody') },
    rejected: { tone: 'red', icon: X, title: t('rx.follow.rejected'), body: said && `${t('rx.follow.reason')} ${said}` },
    cancelled: { tone: 'sand', icon: Ban, title: t('order.head.cancelled'), body: t('order.head.cancelledByMe', { time }) },
  } as const
  const look = status in looks ? looks[status as keyof typeof looks] : null
  const actions: ReactNode = (
    <>
      <SendAgainLink prescription={prescription} isElsewhere={status === 'declined' || status === 'rejected'} block />
      <Button asChild variant="ghost" block>
        <Link to="/">{t('common.home')}</Link>
      </Button>
    </>
  )
  const isWide = useIsWide()
  // What the page knows already, the chat may not have heard yet.
  const closed = chat.chat ? { ...chat, chat: { ...chat.chat, isOpen: false } } : chat
  return (
    <ChatPage
      order={prescription}
      isLive={false}
      chat={closed}
      view={view}
      onView={onView}
      head={look && <StatusHead {...look} />}
      compactHead={look && <StatusHead {...look} isCompact />}
      after={!isWide && actions}
      details={
        <>
          <PrescriptionTimeline prescription={prescription} />
          <SentCard prescription={prescription} />
          <BottomBar className="gap-1">{actions}</BottomBar>
        </>
      }
    />
  )
}

/** A prescription until it is an order. The page of the order takes its place under the same link. */
export function FollowPage(props: FollowProps) {
  const { status } = props.prescription
  // An accepted one is an order: the next answer has it.
  useLiveOrders(props.userId, status === 'pending' || status === 'quoted' || status === 'accepted')
  if (status === 'pending') return <Reviewing {...props} />
  if (status === 'quoted') return <Quoted {...props} />
  return <Ended {...props} />
}
