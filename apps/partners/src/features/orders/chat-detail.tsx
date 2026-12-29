import { formatNumber } from '@laffa/shared'
import { Tabs } from '@laffa/ui/components/tabs'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { type ReactNode, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail } from '../dashboard/detail'

export const CHAT_VIEWS = ['chat', 'details'] as const
export type ChatView = (typeof CHAT_VIEWS)[number]

const query = () => window.matchMedia('(min-width: 80rem)')
function subscribe(onChange: () => void) {
  const roomy = query()
  roomy.addEventListener('change', onChange)
  return () => roomy.removeEventListener('change', onChange)
}
/** Whether the chat and what it is about stand beside each other. A small laptop has a list and a panel, and no room for two in it. */
export const useIsBeside = () => useSyncExternalStore(subscribe, () => query().matches, () => false)

type ChatDetailProps = {
  title: ReactNode
  /** Who it is about. */
  subtitle?: ReactNode
  badge?: ReactNode
  action?: ReactNode
  view: ChatView
  onView(view: ChatView): void
  /** What is new while a phone shows the details. */
  unread?: number
  /** What has to be seen before anything else. */
  notices?: ReactNode
  talk: ReactNode
  /** Under the chat: the field, or why there is none. */
  writer: ReactNode
  /** Over the field of a phone, where the buttons of the details are out of sight. */
  chatActions?: ReactNode
  details: ReactNode
  /** The buttons of the details. */
  footer?: ReactNode
  onClose(): void
}

/** A chat and what it is about: beside each other in a wide panel, and two tabs on a phone. It belongs in a Split. */
export function ChatDetail({ title, subtitle, badge, action, view, onView, unread = 0, notices, talk, writer, chatActions, details, footer, onClose }: ChatDetailProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const isBeside = useIsBeside()
  if (isBeside) {
    return (
      <Detail title={title} badge={badge} action={action} footer={footer} onClose={onClose}>
        {subtitle && <p className="-mt-3 text-small text-muted-foreground">{subtitle}</p>}
        {notices}
        {/* On a short screen the panel scrolls as well, so that a long message still has its button. */}
        <div className="grid min-h-70 flex-1 grid-cols-2 grid-rows-[minmax(0,1fr)] gap-4">
          {/* Each scrolls by itself, so the field is in sight beside a long form. "relative" keeps what only a screen reader sees inside. */}
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-background">
            <div className="relative min-h-0 flex-1 overflow-y-auto p-3">{talk}</div>
            <div className="border-t p-3">{writer}</div>
          </div>
          {/* The margin leaves room for the focus rings. */}
          <div className="relative -m-1 flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto p-1">{details}</div>
        </div>
      </Detail>
    )
  }
  const isChat = view === 'chat'
  return (
    <Detail
      title={title}
      pageSubtitle={subtitle}
      badge={badge}
      action={action}
      footer={
        isChat ? (
          <div className="flex flex-col gap-2">
            {chatActions}
            {writer}
          </div>
        ) : (
          footer
        )
      }
      onClose={onClose}
    >
      <Tabs
        isEven
        label={t('chat.tab')}
        value={view}
        onChange={onView}
        tabs={[
          { value: 'chat', label: t('chat.tab'), ...(!isChat && unread > 0 && { count: { shown: formatNumber(unread, locale), label: t('chat.unread', { count: unread }) } }) },
          { value: 'details', label: t('chat.details') },
        ]}
        className="flex flex-1 flex-col gap-3 pt-3 pb-3"
      >
        {isWide && subtitle && <p className="text-small text-muted-foreground">{subtitle}</p>}
        {notices}
        {isChat ? talk : details}
      </Tabs>
    </Detail>
  )
}
