import { formatNumber } from '@laffa/shared'
import { Tabs } from '@laffa/ui/components/tabs'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Detail } from '../dashboard/detail'

export const CHAT_VIEWS = ['chat', 'details'] as const
export type ChatView = (typeof CHAT_VIEWS)[number]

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
  if (isWide) {
    return (
      <Detail title={title} badge={badge} action={action} footer={footer} onClose={onClose}>
        {subtitle && <p className="-mt-3 text-small text-muted-foreground">{subtitle}</p>}
        {notices}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {/* It stays in sight beside a long form. */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-xl bg-background xl:sticky xl:top-0">
            <div className="max-h-[calc(100dvh-22rem)] min-h-60 overflow-y-auto p-3">{talk}</div>
            <div className="border-t p-3">{writer}</div>
          </div>
          <div className="flex min-w-0 flex-col gap-3">{details}</div>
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
        {notices}
        {isChat ? talk : details}
      </Tabs>
    </Detail>
  )
}
