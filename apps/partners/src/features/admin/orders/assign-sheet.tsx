import { type AdminOrder, centerDriversQuery, type CenterDriver } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { PickSheet } from './pick-sheet'

type AssignSheetProps = {
  order: Pick<AdminOrder, 'center' | 'payCents' | 'driver'>
  pending: boolean
  onAnswer(driver: CenterDriver): void
  onClose(): void
}

/** The drivers of the center, with who is free. */
export function AssignSheet({ order, ...props }: AssignSheetProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  // Read again each time: who was free for the last order says nothing about this one.
  const query = useQuery({ ...centerDriversQuery(useSupabase(), order.center.id), gcTime: 0 })
  return (
    <PickSheet
      {...props}
      hint={t('admin.orders.assignBody', { amount: formatPrice(order.payCents, locale) })}
      confirmLabel={t('admin.orders.assignConfirm')}
      query={query}
      people={query.data?.drivers.filter(({ id }) => id !== order.driver?.id) ?? []}
      stateOf={({ isAvailable, openOrders }) => t(isAvailable ? 'admin.orders.available' : 'admin.orders.unavailable', { open: openOrders, max: query.data?.maxOpenOrders })}
      emptyText={t('admin.orders.noDrivers')}
      goneText={t('errors.driver_not_available')}
    />
  )
}
