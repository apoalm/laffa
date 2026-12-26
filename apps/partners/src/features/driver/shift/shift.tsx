import {
  type DriverOffer, driverOffersQuery, driverOrderQuery, type DriverOrderSummary, DRIVING_KEY, setAvailable, watchDriving,
} from '@laffa/api'
import type { Driving } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useChange } from '../../dashboard/use-change'
import { useSound } from '../../dashboard/use-sound'

type Shift = {
  userId: string
  supportPhone: string | null
  driving: Driving
  /** Those that can be taken, the oldest first. Undefined until they are read once. */
  offers: DriverOffer[] | undefined
  /** Those that are with the driver, the oldest first. */
  orders: DriverOrderSummary[]
  /** Those that an admin gave them and that they did not open yet. */
  given: DriverOrderSummary[]
  /** The driver opened an order. */
  see(orderId: string): void
  /** New orders can be heard. */
  isHearing: boolean
  /** The orders could not be read the last time, so one may be missing. */
  isOffline: boolean
  isChanging: boolean
  /** Makes the driver available, with the sound. Call it from a press. */
  start(): Promise<void>
  stop(): void
  /** Only the sound, after a reload. Call it from a press. */
  hear(): Promise<void>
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
  /** Reading one of the two failed the last time. */
  isOffline: boolean
  children: ReactNode
}

/** Listens for orders on every page of the dashboard, and says once when one comes, or leaves. */
export function ShiftProvider({ userId, supportPhone, driving, orders, isOffline, children }: ShiftProviderProps) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: offers, isError } = useQuery(driverOffersQuery(client))
  const sound = useSound()
  const { chime } = sound
  const centerId = driving.center.id

  useEffect(
    () => watchDriving(client, { userId, centerId }, () => void queryClient.invalidateQueries({ queryKey: DRIVING_KEY })),
    [client, queryClient, userId, centerId],
  )

  // What waited already when the driver starts is not new.
  const isStarting = useRef(false)
  const knownOffers = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (!offers) return
    const before = knownOffers.current
    knownOffers.current = new Set(offers.map(({ orderId }) => orderId))
    if (before && !isStarting.current && offers.some(({ orderId }) => !before.has(orderId))) chime()
  }, [offers, chime])

  /** An order is not with the driver any more, and it was not them who ended it. */
  const explain = useCallback(
    async ({ id, number }: DriverOrderSummary) => {
      const order = await queryClient.fetchQuery({ ...driverOrderQuery(client, id, userId), staleTime: 0, retry: false }).catch(() => null)
      // Brought or given up, here or on another phone.
      if (order && order.status !== 'cancelled') return
      chime()
      toast.error(t(order ? 'driver.orders.cancelledToast' : 'driver.orders.goneToast', { number: `#${number}` }))
    },
    [client, queryClient, userId, chime, t],
  )
  const knownOrders = useRef(orders)
  useEffect(() => {
    const before = knownOrders.current
    knownOrders.current = orders
    if (before === orders) return
    const isIn = (list: DriverOrderSummary[], { id }: DriverOrderSummary) => list.some((one) => one.id === id)
    // A failed one leaves when its store has the items back, which is how it should end.
    for (const order of before) if (order.status !== 'failed' && !isIn(orders, order)) void explain(order)
    if (orders.some((order) => isWaiting(order) && !isIn(before, order))) chime()
  }, [orders, explain, chime])

  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())
  const see = useCallback((orderId: string) => setSeen((before) => (before.has(orderId) ? before : new Set(before).add(orderId))), [])
  const given = useMemo(() => orders.filter((order) => isWaiting(order) && !seen.has(order.id)), [orders, seen])

  const { mutate, mutateAsync, isPending } = useChange(DRIVING_KEY, (isAvailable: boolean) => setAvailable(client, userId, isAvailable))
  const value = useMemo<Shift>(
    () => ({
      userId,
      supportPhone,
      driving,
      offers,
      orders,
      given,
      see,
      isHearing: sound.isOn && driving.state !== 'off',
      isOffline: isOffline || isError,
      isChanging: isPending,
      async start() {
        isStarting.current = true
        // Both at once: the browser allows a sound only right after the press.
        const [change] = await Promise.allSettled([mutateAsync(true), sound.start()])
        // The page draws them later, and they are old by then.
        const waiting = queryClient.getQueryData(driverOffersQuery(client).queryKey)
        knownOffers.current = new Set(waiting?.map(({ orderId }) => orderId))
        isStarting.current = false
        if (change.status === 'rejected') sound.stop()
      },
      stop: () => mutate(false, { onSuccess: () => sound.stop() }),
      async hear() {
        await sound.start()
      },
    }),
    [client, queryClient, userId, supportPhone, driving, offers, orders, given, see, sound, isOffline, isError, isPending, mutate, mutateAsync],
  )
  return <ShiftContext value={value}>{children}</ShiftContext>
}

/** An admin gave it to the driver, who did not go for it yet. */
const isWaiting = (order: DriverOrderSummary) => order.isAssignedByLaffa && order.status === 'driver_assigned'
