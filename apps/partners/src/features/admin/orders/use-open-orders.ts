import { adminOpenOrdersQuery, type AdminWork, platformSettingsQuery } from '@laffa/api'
import { chatAlert, orderAlert, serviceAlert } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'

import { useNow } from '../../../lib/use-now'
import type { WorkAlert } from './order-badge'

/** They hardly ever change, and many parts of a page ask for them. */
export const useLimits = () => useQuery({ ...platformSettingsQuery(useSupabase()), staleTime: 60_000 })

/** Says whether something is stuck now. Undefined until the limits are read: then nobody can tell. */
export function useAlertOf(): ((work: AdminWork) => WorkAlert | null) | undefined {
  const { data: settings } = useLimits()
  const now = useNow()
  if (!settings) return undefined
  const limits = { merchantMinutes: settings.merchant_response_minutes, driverMinutes: settings.driver_accept_minutes }
  return (work) => {
    if (work.kind === 'service') return serviceAlert(work, { craftsmanMinutes: settings.craftsman_accept_minutes }, now)
    // A pharmacy has as long as any store, for every message until there is an order.
    return work.kind === 'order' ? orderAlert(work, limits, now) : chatAlert(work, limits, now)
  }
}

/** What is not over: what is stuck, and what goes its way. */
export function useOpenOrders() {
  const orders = useQuery(adminOpenOrdersQuery(useSupabase()))
  const settings = useLimits()
  const alertOf = useAlertOf()
  const failed = [orders, settings].filter(({ isError }) => isError)
  const isKnown = orders.data && alertOf
  return {
    stuck: isKnown && orders.data.filter((work) => alertOf(work)),
    moving: isKnown && orders.data.filter((work) => !alertOf(work)),
    error: failed[0]?.error,
    isRetrying: failed.some(({ isFetching }) => isFetching),
    retry: () => failed.forEach((query) => void query.refetch()),
  }
}
