import { adminOpenOrdersQuery, type AdminWork, platformSettingsQuery } from '@laffa/api'
import { type OrderAlert, orderAlert } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'

import { useNow } from '../../../lib/use-now'

/** They hardly ever change, and many parts of a page ask for them. */
export const useLimits = () => useQuery({ ...platformSettingsQuery(useSupabase()), staleTime: 60_000 })

/** Says whether something is stuck now. Undefined until the limits are read: then nobody can tell. */
export function useAlertOf(): ((work: AdminWork) => OrderAlert | null) | undefined {
  const { data: settings } = useLimits()
  const now = useNow()
  if (!settings) return undefined
  const limits = { merchantMinutes: settings.merchant_response_minutes, driverMinutes: settings.driver_accept_minutes }
  return (work) => {
    if (work.kind === 'order') return orderAlert(work, limits, now)
    // A pharmacy has as long as any store. After its quote it is up to the customer, and the quote ends by itself.
    return work.status === 'pending' ? orderAlert({ status: 'pending', createdAt: work.createdAt, offeredAt: null }, limits, now) : null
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
