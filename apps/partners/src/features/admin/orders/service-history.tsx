import type { AdminService, ServiceEvent } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { History } from './order-history'

/** Everything that happened to a request for a craftsman, who did it, and every price. */
export function ServiceHistory({ events }: Pick<AdminService, 'events'>) {
  const { t } = useTranslation()
  const locale = useLocale()
  function textOf({ kind, craftsmanName, cents }: ServiceEvent) {
    if (kind === 'cancelledByCustomer' || kind === 'cancelledByLaffa') return t(`admin.orders.event.${kind}`)
    return t(`admin.craft.event.${kind}`, { craftsman: craftsmanName ? `\u2068${craftsmanName}\u2069` : t('admin.craft.craftsman'), price: formatPrice(cents ?? 0, locale) })
  }
  return <History lines={events.map((event) => ({ key: event.key, at: event.at, text: textOf(event), reason: event.reason, isByLaffa: event.isByLaffa }))} />
}
