import type { AdminWork } from '@laffa/api'
import { formatShortDay, nameIn } from '@laffa/shared'
import { SectionTile } from '@laffa/ui/components/section-tile'
import { useWhen } from '@laffa/web-core/lib/use-when'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { useRequestName } from '../../craftsman/jobs/job-state'
import { routeText } from '../../orders/route-text'
import { OrderBadge, type WorkAlert } from './order-badge'
import type { AdminOrderTab } from './order-state'

type OrderRowProps = { order: AdminWork; alert?: WorkAlert | null; search: { tab: AdminOrderTab; number?: number } }

export function OrderRow({ order, alert, search }: OrderRowProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const now = useNow()
  const { short } = useWhen()
  const nameOf = useRequestName()
  const isService = order.kind === 'service'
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
          {isService ? (
            <span className="flex min-w-0 items-center gap-2 font-extrabold">
              <SectionTile size="xs" color="purple" icon={order.trade.icon} />
              {nameOf(order)}
            </span>
          ) : (
            <span className="font-extrabold">
              {t(order.kind === 'order' ? 'merchant.orders.order' : 'merchant.rx.request')} <bdi>#{order.number}</bdi>
            </span>
          )}{' '}
          <OrderBadge work={order} alert={alert} />
        </span>{' '}
        <span className="mt-1 block text-hint text-muted-foreground wrap-anywhere">
          {isService ? `${nameIn(locale, order.zone)} · ${order.closedAt ? formatShortDay(order.closedAt, now, locale) : short(order, now)}` : routeText(t, locale, order)}
        </span>{' '}
        <span className="block text-hint text-muted-foreground wrap-anywhere">
          <bdi>{order.customerName}</bdi> · {nameIn(locale, order.center)}
        </span>
      </Link>
    </li>
  )
}
