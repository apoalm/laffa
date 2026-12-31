import type { AdminPrescription } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Notice } from '@laffa/ui/components/notice'
import type { ChatState } from '@laffa/web-core/lib/use-chat'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { OfflineNotice } from '../../dashboard/offline-notice'
import { ChatDetail, type ChatView } from '../../orders/chat-detail'
import { PersonBox } from '../../orders/person-box'
import { PrescriptionBox } from '../../orders/prescription-box'
import { storeName } from '../../orders/route-text'
import { CustomerLink } from '../customers/customer-link'
import { AdminChat, ReadOnly } from './admin-chat'
import { OrderBadge, useAlertText } from './order-badge'
import { PrescriptionHistory } from './order-history'
import { useAlertOf } from './use-open-orders'

type PrescriptionPanelProps = { request: AdminPrescription; chat: ChatState; view: ChatView; onView(view: ChatView): void; isOffline: boolean; onClose(): void }

/** A prescription that is no order. An admin reads the chat and can call both sides, and changes nothing. */
export function PrescriptionPanel({ request, chat, view, onView, isOffline, onClose }: PrescriptionPanelProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const alert = useAlertOf()?.(request)
  const alertText = useAlertText()
  const store = storeName(locale, request)
  return (
    <ChatDetail
      title={
        <>
          {t('merchant.rx.request')} <bdi>#{request.number}</bdi>
        </>
      }
      // The header of a phone has no room for more than the state.
      badge={<OrderBadge work={request} alert={isWide ? alert : null} />}
      view={view}
      onView={onView}
      onClose={onClose}
      notices={
        <>
          {/* A wide screen says it above the list. */}
          {isOffline && !isWide && <OfflineNotice />}
          {alert && (
            <Notice tone="warning">
              {alertText(alert)}. {t(alert.kind === 'stalled' ? 'admin.rx.stalledHint' : 'admin.rx.lateHint')}
            </Notice>
          )}
        </>
      }
      talk={<AdminChat chat={chat} customerName={request.customerName} storeName={store} />}
      writer={<ReadOnly />}
      details={
        <>
          <PersonBox role={t('admin.rx.pharmacy')} name={store} call={{ phone: request.store.phone, label: t('driver.orders.callStore', { name: store }) }}>
            <p className="text-small text-muted-foreground wrap-anywhere">
              <bdi>{request.store.address}</bdi>
            </p>
          </PersonBox>
          <PersonBox
            role={t('admin.orders.customer')}
            name={request.customerName}
            call={request.customerPhone === null ? null : { phone: request.customerPhone, label: t('driver.orders.callCustomer', { name: request.customerName }) }}
          >
            <p className="text-small text-muted-foreground">{nameIn(locale, request.zone)}</p>
            <p>
              <CustomerLink id={request.customerId} />
            </p>
          </PersonBox>
          <PrescriptionBox paths={request.photos} />
          <PrescriptionHistory events={request.events} />
        </>
      }
    />
  )
}
