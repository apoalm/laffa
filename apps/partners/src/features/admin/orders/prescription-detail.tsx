import type { AdminPrescription } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Notice } from '@laffa/ui/components/notice'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { PrivatePhoto } from '../../../components/photo'
import { Detail } from '../../dashboard/detail'
import { OfflineNotice } from '../../dashboard/offline-notice'
import { Box } from '../../orders/box'
import { Columns } from '../../orders/columns'
import { PersonBox } from '../../orders/person-box'
import { storeName } from '../../orders/route-text'
import { SentQuote } from '../../orders/sent-quote'
import { CustomerLink } from '../customers/customer-link'
import { OrderBadge } from './order-badge'
import { PrescriptionHistory } from './order-history'
import { useAlertOf } from './use-open-orders'

/** What the customer sent: every photo, and their note. */
function Sent({ photos, note }: Pick<AdminPrescription, 'photos' | 'note'>) {
  const { t } = useTranslation()
  const label = t('merchant.rx.photo')
  return (
    <Box>
      <h3 className="pb-2 text-option font-extrabold">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {photos.map((path, place) => (
          <div key={path} className="w-24">
            <PrivatePhoto path={path} label={photos.length > 1 ? `${label} ${place + 1}` : label} caption="" className="h-24" />
          </div>
        ))}
      </div>
      {note && (
        <p className="pt-2 text-small text-muted-foreground wrap-anywhere">
          <span>{t('admin.rx.customerNote')}</span> <bdi>{note}</bdi>
        </p>
      )}
    </Box>
  )
}

/** A prescription that is no order. An admin can call both sides, and changes nothing: the customer cancels, and a quote ends by itself. */
export function PrescriptionPanel({ request, isOffline, onClose }: { request: AdminPrescription; isOffline: boolean; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const alert = useAlertOf()?.(request)
  const store = storeName(locale, request)
  const people = (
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
    </>
  )
  const about = (
    <>
      <Sent photos={request.photos} note={request.note} />
      <PrescriptionHistory events={request.events} />
    </>
  )
  return (
    <Detail
      title={
        <>
          {t('merchant.rx.request')} <bdi>#{request.number}</bdi>
        </>
      }
      // The header of a phone has no room for more than the state.
      badge={<OrderBadge work={request} alert={isWide ? alert : null} />}
      onClose={onClose}
    >
      {/* A wide screen says it above the list. */}
      {isOffline && !isWide && <OfflineNotice />}
      {alert && (
        <Notice tone="warning">
          {t('admin.rx.noAnswer', { count: alert.minutes })}. {t('admin.rx.noAnswerHint')}
        </Notice>
      )}
      {isWide ? <Columns>{people}</Columns> : people}
      {request.items.length > 0 && <SentQuote request={request} />}
      {isWide ? <Columns>{about}</Columns> : about}
    </Detail>
  )
}
