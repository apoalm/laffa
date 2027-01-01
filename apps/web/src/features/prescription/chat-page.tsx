import { formatNumber } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Notice } from '@laffa/ui/components/notice'
import { Tabs } from '@laffa/ui/components/tabs'
import { ChatWriter, PrescriptionChat, type QuoteEntry } from '@laffa/web-core/components/prescription-chat'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { cartStoreName } from '../../lib/names'
import { LiveBadge } from '../orders/live-badge'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'

export const CHAT_VIEWS = ['chat', 'details'] as const
export type ChatView = (typeof CHAT_VIEWS)[number]

type ChatPageProps = {
  order: { number: number; storeName: string; storeNameEn: string | null; unread: number }
  isLive: boolean
  chat: ChatState
  view: ChatView
  onView(view: ChatView): void
  /** Where it stands. Left out where the chat itself says it. */
  head: ReactNode
  /** The same with less room, over the chat of a phone. */
  compactHead?: ReactNode
  /** Something to answer, above the chat of a phone and beside the one of a wide screen. */
  ask?: ReactNode
  quoteActions?(quote: QuoteEntry): ReactNode
  /** Right above the field. */
  notice?: ReactNode
  /** Under the chat once nobody writes any more. */
  after?: ReactNode
  /** Everything else: a tab of its own on a phone, and beside the chat on a wide screen. */
  details: ReactNode
}

/** A prescription and its order in one page, from the first message to the door. */
export function ChatPage({ order, isLive, chat, view, onView, head, compactHead, ask, quoteActions, notice, after, details }: ChatPageProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const isWide = useIsWide()
  const storeName = cartStoreName(locale, order)
  const talk = (
    <PrescriptionChat
      state={chat}
      names={{ customer: t('chat.you'), pharmacy: storeName }}
      about={t('rx.chat.about')}
      now={now}
      texts={{
        sums: (items, delivery) => [[t('cart.delivery'), delivery], [t('cart.total'), items + delivery]],
        accepted: t('rx.chat.accepted'),
        event: ({ event }, time) => {
          if (event === 'accepted') return t('rx.chat.acceptedAt', { time })
          return event === 'cancelled' ? t('order.step.cancelled') : t(`rx.step.${event as 'declined' | 'rejected' | 'expired' | 'abandoned'}`)
        },
      }}
      quoteActions={quoteActions}
    />
  )
  const writer = (
    <>
      {notice && <Notice tone="info">{notice}</Notice>}
      <ChatWriter state={chat} label={t('rx.chat.write')} />
      {chat.chat && !chat.chat.isOpen && after}
    </>
  )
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
          subtitle={storeName}
          end={isLive && <LiveBadge />}
        />
      }
      hasNav={false}
      hasCart={false}
      className={isWide ? 'grid grid-cols-[minmax(0,1fr)_24rem] items-start gap-6' : 'flex flex-col'}
    >
      {isWide ? (
        <>
          <Card className="flex min-w-0 flex-col overflow-hidden p-0">
            {/* On a wide screen the chat scrolls by itself, beside what it is about. "relative" keeps what only a screen reader sees inside. */}
            <div className="relative h-[calc(100dvh-20rem)] min-h-100 overflow-y-auto bg-background p-4">{talk}</div>
            <div className="flex flex-col gap-2 border-t p-4">{writer}</div>
          </Card>
          <div className="flex min-w-0 flex-col gap-3">
            {head}
            {ask}
            {details}
          </div>
        </>
      ) : (
        <Tabs
          isEven
          label={t('order.title')}
          value={view}
          onChange={onView}
          tabs={[
            { value: 'chat', label: t('chat.tab'), ...(view !== 'chat' && order.unread > 0 && { count: { shown: formatNumber(order.unread, locale), label: t('chat.unread', { count: order.unread }) } }) },
            { value: 'details', label: t('chat.details') },
          ]}
          className="flex flex-1 flex-col gap-3 pt-3"
        >
          {view === 'chat' ? (
            <>
              {compactHead}
              {ask}
              <div className="flex-1 pb-3">{talk}</div>
              <BottomBar>{writer}</BottomBar>
            </>
          ) : (
            <>
              {head}
              {details}
            </>
          )}
        </Tabs>
      )}
    </ShopShell>
  )
}
