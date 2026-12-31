import {
  type DriverOffer, driverOffersQuery, driverOrderQuery, type DriverOrderSummary, DRIVING_KEY, drivingQuery, setAvailable, watchDriving,
} from '@laffa/api'
import type { Driving } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { readNow } from '../../dashboard/read-now'
import { type ShiftNews, useShiftNews } from '../../dashboard/use-shift-news'

type Shift = Omit<ShiftNews<DriverOrderSummary>, 'isSoundOn'> & {
  userId: string
  supportPhone: string | null
  driving: Driving
  /** Those that can be taken, the oldest first. Undefined until they are read once. */
  offers: DriverOffer[] | undefined
  /** Those that are with the driver, the oldest first. */
  orders: DriverOrderSummary[]
  /** New orders can be heard. */
  isHearing: boolean
  /** The orders could not be read the last time, so one may be missing. */
  isOffline: boolean
}

const ShiftContext = createContext<Shift | null>(null)

export function useShift(): Shift {
  const shift = useContext(ShiftContext)
  if (!shift) throw new Error('useShift needs the ShiftProvider around it.')
  return shift
}

type ShiftProviderProps = {
  userId: string
  supportPhone: string | null
  driving: Driving
  orders: DriverOrderSummary[]
  /** When the orders were read. */
  readAt: number
  /** Reading one of the two failed the last time. */
  isOffline: boolean
  children: ReactNode
}

/** Listens for orders on every page of the dashboard, and says once when one comes, or leaves. */
export function ShiftProvider({ userId, supportPhone, driving, orders, readAt, isOffline, children }: ShiftProviderProps) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: offers, isError } = useQuery(driverOffersQuery(client))
  const centerId = driving.center.id

  useEffect(
    () => watchDriving(client, { userId, centerId }, () => void queryClient.invalidateQueries({ queryKey: DRIVING_KEY })),
    [client, queryClient, userId, centerId],
  )

  const { isSoundOn, ...news } = useShiftNews({
    queryKey: DRIVING_KEY,
    offerIds: useMemo(() => offers && idsOf(offers), [offers]),
    readOfferIds: () => idsOf(queryClient.getQueryData(driverOffersQuery(client).queryKey) ?? []),
    jobs: orders,
    readAt,
    isGiven: (order) => order.isAssignedByLaffa && order.status === 'driver_assigned',
    // A failed one leaves when its store has the items back, which is how it should end.
    endsQuietly: (order) => order.status === 'failed',
    async explain(order) {
      const now = await readNow(queryClient, driverOrderQuery(client, order.id, userId))
      // Brought or given up, here or on another phone.
      if (now && now.status !== 'cancelled') return null
      // An account that was suspended reads no orders at all, and gets a page of its own.
      if (!now) await queryClient.fetchQuery({ ...drivingQuery(client), staleTime: 0 })
      return { title: t(now ? 'driver.orders.cancelledToast' : 'driver.orders.goneToast', { number: `#${order.number}` }) }
    },
    setAvailable: (isAvailable) => setAvailable(client, userId, isAvailable),
    wantsSound: driving.state !== 'off',
  })
  return (
    <ShiftContext
      value={{ userId, supportPhone, driving, offers, orders, isHearing: isSoundOn && driving.state !== 'off', isOffline: isOffline || isError, ...news }}
    >
      {children}
    </ShiftContext>
  )
}

const idsOf = (offers: DriverOffer[]) => offers.map(({ orderId }) => orderId)
