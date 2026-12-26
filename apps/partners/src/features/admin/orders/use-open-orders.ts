import { adminOpenOrdersQuery, type AdminOrderSummary, platformSettingsQuery } from '@laffa/api'
import { type OrderAlert, orderAlert } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'

import { useNow } from '../../../lib/use-now'

type Waiting = Pick<AdminOrderSummary, 'status' | 'createdAt' | 'offeredAt'>

/** They hardly ever change, and many parts of a page ask for them. */
export const useLimits = () => useQuery({ ...platformSettingsQuery(useSupabase()), staleTime: 60_000 })

/** Says whether an order is stuck now. Undefined until the limits are read: then nobody can tell. */
export function useAlertOf(): ((order: Waiting) => OrderAlert | null) | undefined {
  const { data: settings } = useLimits()
  const now = useNow()
  if (!settings) return undefined
  const limits = { merchantMinutes: settings.merchant_response_minutes, driverMinutes: settings.driver_accept_minutes }
  return (order) => orderAlert(order, limits, now)
}

/** The orders that are not over: those that are stuck, and those that go their way. */
export function useOpenOrders() {
  const orders = useQuery(adminOpenOrdersQuery(useSupabase()))
  const settings = useLimits()
  const alertOf = useAlertOf()
  const failed = [orders, settings].filter(({ isError }) => isError)
  const isKnown = orders.data && alertOf
  return {
    stuck: isKnown && orders.data.filter((order) => alertOf(order)),
    moving: isKnown && orders.data.filter((order) => !alertOf(order)),
    error: failed[0]?.error,
    isRetrying: failed.some(({ isFetching }) => isFetching),
    retry: () => failed.forEach((query) => void query.refetch()),
  }
}
