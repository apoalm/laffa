import type { DriverOrder } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Box } from '../../orders/box'
import { CallLink } from '../../orders/call-link'
import { storeName } from '../../orders/route-text'
import { minutesUntil } from './order-state'

export function StoreBox({ order, now }: { order: DriverOrder; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const name = storeName(locale, order)
  const minutes = order.status === 'driver_assigned' && order.readyAt ? minutesUntil(order.readyAt, now) : undefined
  return (
    <Box>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-hint font-semibold text-muted-foreground">{t('driver.orders.store')}</p>
        {minutes !== undefined && (
          <Badge variant={minutes ? 'paused' : 'open'}>
            <Clock aria-hidden />
            {minutes ? t('driver.orders.readyIn', { count: minutes }) : t('driver.offers.ready')}
          </Badge>
        )}
      </div>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      <p className="text-small text-muted-foreground wrap-anywhere">
        <bdi>{order.store.address}</bdi>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CallLink phone={order.store.phone} label={t('driver.orders.callStore', { name })} className="lg:bg-card" />
      </div>
    </Box>
  )
}
