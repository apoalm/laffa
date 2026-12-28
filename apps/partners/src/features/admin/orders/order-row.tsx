import type { AdminWork } from '@laffa/api'
import { nameIn, type OrderAlert } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { routeText } from '../../orders/route-text'
import { OrderBadge } from './order-badge'
import type { AdminOrderTab } from './order-state'

type OrderRowProps = { order: AdminWork; alert?: OrderAlert | null; search: { tab: AdminOrderTab; number?: number } }

export function OrderRow({ order, alert, search }: OrderRowProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <li className="rounded-xl border-2 border-transparent bg-card shadow-sm has-[[aria-current=page]]:border-navy-800">
      <Link
        to="/admin/orders/$orderId"
        params={{ orderId: order.id }}
        search={search}
        activeOptions={{ includeSearch: false }}
        className="block rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="font-extrabold">
            {t(order.kind === 'order' ? 'merchant.orders.order' : 'merchant.rx.request')} <bdi>#{order.number}</bdi>
          </span>{' '}
          <OrderBadge work={order} alert={alert} />
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">{routeText(t, locale, order)}</span>{' '}
        <span className="block text-hint text-muted-foreground wrap-anywhere">
          <bdi>{order.customerName}</bdi> · {nameIn(locale, order.center)}
        </span>
      </Link>
    </li>
  )
}
