import { type MyStore, openOrdersQuery, ORDERS_KEY, type StoreWork, watchOrders, workTab } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react'

import { useSound } from '../../dashboard/use-sound'

type Reception = {
  /** New orders ring. False until somebody pressed the button, and again when the browser took the sound away. */
  isReceiving: boolean
  /** The orders could not be read the last time, so one may be missing. */
  isOffline: boolean
  /** Those that wait for an answer, the oldest first. */
  newOrders: StoreWork[]
  /** Call it from a press. */
  start(): Promise<void>
}

const ReceptionContext = createContext<Reception | null>(null)

export function useReception(): Reception {
  const reception = useContext(ReceptionContext)
  if (!reception) throw new Error('useReception needs the ReceptionProvider around it.')
  return reception
}

const NONE: StoreWork[] = []

/** Watches the orders and the prescriptions of the store on every page of the dashboard, and rings until each new one is answered. */
export function ReceptionProvider({ store, children }: { store: MyStore; children: ReactNode }) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const storeId = store.id
  const { data: orders = NONE, isError: isOffline } = useQuery(openOrdersQuery(client, store))
  const newOrders = useMemo(() => orders.filter((order) => workTab(order) === 'new'), [orders])
  const sound = useSound()
  const { isOn: isReceiving, ring, hush } = sound

  useEffect(
    () => watchOrders(client, storeId, () => void queryClient.invalidateQueries({ queryKey: ORDERS_KEY })),
    [client, queryClient, storeId],
  )

  const mustRing = isReceiving && newOrders.length > 0
  useEffect(() => {
    if (mustRing) ring()
    else hush()
  }, [mustRing, ring, hush])

  const value = useMemo<Reception>(
    () => ({
      isReceiving,
      isOffline,
      newOrders,
      async start() {
        await sound.start()
      },
    }),
    [isReceiving, isOffline, newOrders, sound],
  )
  return <ReceptionContext value={value}>{children}</ReceptionContext>
}
