import type { DriverOrderSummary } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { routeText } from '../../orders/route-text'
import { type DriverTab, orderState } from './order-state'

export function OrderRow({ order, tab }: { order: DriverOrderSummary; tab: DriverTab }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { name, look, amount } = orderState(order)
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/driver/orders/$orderId"
        params={{ orderId: order.id }}
        search={{ tab }}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-extrabold">
            {t('merchant.orders.order')} <bdi>#{order.number}</bdi>
          </span>{' '}
          <Badge variant={look}>{t(`driver.orders.state.${name}`)}</Badge>
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">{routeText(t, locale, order)}</span>{' '}
        {amount && (
          <span className="flex flex-wrap items-center justify-between gap-x-2">
            <span className="text-small text-muted-foreground">{t(`driver.orders.${amount[0]}`)}</span>{' '}
            {amount[1] !== null && <span className="font-extrabold">{formatPrice(amount[1], locale)}</span>}
          </span>
        )}
      </Link>
    </li>
  )
}
