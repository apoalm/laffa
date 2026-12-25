import { openOrdersQuery, ORDERS_KEY, type OrderSummary, orderTab, watchOrders } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { type Alarm, createAlarm } from './alarm-sound'
import { useWakeLock } from './use-wake-lock'

type Reception = {
  /** New orders ring. False until somebody pressed the button, and again when the browser took the sound away. */
  isReceiving: boolean
  /** The orders could not be read the last time, so one may be missing. */
  isOffline: boolean
  /** Those that wait for an answer, the oldest first. */
  newOrders: OrderSummary[]
  /** Call it from a press. */
  start(): Promise<void>
}

const ReceptionContext = createContext<Reception | null>(null)

export function useReception(): Reception {
  const reception = useContext(ReceptionContext)
  if (!reception) throw new Error('useReception needs the ReceptionProvider around it.')
  return reception
}

const NONE: OrderSummary[] = []

/** Watches the orders of the store on every page of the dashboard, and rings until each new one is answered. */
export function ReceptionProvider({ storeId, children }: { storeId: string; children: ReactNode }) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: orders = NONE, isError: isOffline } = useQuery(openOrdersQuery(client, storeId))
  const newOrders = useMemo(() => orders.filter((order) => orderTab(order) === 'new'), [orders])
  const [isReceiving, setIsReceiving] = useState(false)
  const alarm = useRef<Alarm | null>(null)

  useEffect(
    () => watchOrders(client, storeId, () => void queryClient.invalidateQueries({ queryKey: ORDERS_KEY })),
    [client, queryClient, storeId],
  )

  const mustRing = isReceiving && newOrders.length > 0
  useEffect(() => {
    if (mustRing) alarm.current?.ring()
    else alarm.current?.hush()
  }, [mustRing])

  // A phone that was locked may have lost the sound. The page must not say then that it receives orders.
  useEffect(() => {
    if (!isReceiving) return
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      const isAwake = await alarm.current?.wake()
      if (!isAwake) setIsReceiving(false)
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [isReceiving])

  useWakeLock(isReceiving)

  useEffect(
    () => () => {
      alarm.current?.close()
      alarm.current = null
    },
    [],
  )

  const value = useMemo<Reception>(
    () => ({
      isReceiving,
      isOffline,
      newOrders,
      async start() {
        alarm.current ??= createAlarm()
        setIsReceiving(await alarm.current.wake())
      },
    }),
    [isReceiving, isOffline, newOrders],
  )
  return <ReceptionContext value={value}>{children}</ReceptionContext>
}
