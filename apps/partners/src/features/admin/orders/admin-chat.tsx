import type { ChatEntry } from '@laffa/api'
import { ChatNote, PrescriptionChat } from '@laffa/web-core/components/prescription-chat'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'

type EndEvent = Extract<ChatEntry, { kind: 'event' }>['event']

/** What the customer and the pharmacy said, with every quote and what was not sent. An admin only reads. */
export function AdminChat({ chat, customerName, storeName }: { chat: ChatState; customerName: string; storeName: string }) {
  const { t } = useTranslation()
  const now = useNow()
  return (
    <PrescriptionChat
      state={chat}
      names={{ customer: customerName, pharmacy: storeName }}
      now={now}
      texts={{
        sums: (items, delivery) => [[t('admin.orders.deliveryFee'), delivery], [t('admin.rx.total'), items + delivery]],
        accepted: t('merchant.rx.chat.accepted'),
        event: ({ event }, time) =>
          event === 'accepted' ? t('merchant.rx.chat.acceptedAt', { time }) : t(`admin.rx.event.${event as Exclude<EndEvent, 'accepted' | 'delivered' | 'orderClosed'>}`),
        blocked: (by, time) => t(`admin.rx.blocked.${by}`, { time }),
        blockedNote: t('admin.rx.blocked.note'),
      }}
    />
  )
}

export function ReadOnly() {
  const { t } = useTranslation()
  return <ChatNote>{t('admin.rx.readOnly')}</ChatNote>
}
