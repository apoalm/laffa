import type { ChatEntry } from '@laffa/api'
import { PrescriptionChat, type QuoteEntry } from '@laffa/web-core/components/prescription-chat'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { useMyStore } from '../shell/my-store'

type EndEvent = Extract<ChatEntry, { kind: 'event' }>['event']

/** The chat of a prescription as its pharmacy sees it. */
export function PharmacyChat({ chat, customerName, quoteActions }: { chat: ChatState; customerName: string; quoteActions?(quote: QuoteEntry): ReactNode }) {
  const { t } = useTranslation()
  const store = useMyStore()
  const now = useNow()
  const endOf = (event: EndEvent) => {
    if (event === 'cancelled') return t('merchant.orders.state.cancelled')
    return event === 'abandoned' ? t('merchant.rx.chat.abandoned') : t(`merchant.rx.state.${event as 'declined' | 'rejected' | 'expired'}`)
  }
  return (
    <PrescriptionChat
      state={chat}
      names={{ customer: customerName, pharmacy: store.name }}
      about={t('merchant.rx.chat.about')}
      now={now}
      texts={{
        // Neither the delivery nor a coupon is any business of the store.
        sums: (items) => [[t('merchant.orders.driverPays'), items]],
        accepted: t('merchant.rx.chat.accepted'),
        event: ({ event }, time) => (event === 'accepted' ? t('merchant.rx.chat.acceptedAt', { time }) : endOf(event)),
      }}
      quoteActions={quoteActions}
    />
  )
}
