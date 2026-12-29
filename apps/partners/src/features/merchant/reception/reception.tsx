import { CHAT_KEY, openOrdersQuery, ORDERS_KEY, type StoreWork, watchOrders, workTab } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef } from 'react'

import { useSound } from '../../dashboard/use-sound'

type Reception = {
  /** New orders ring. False until somebody pressed the button, and again when the browser took the sound away. */
  isReceiving: boolean
  /** The orders could not be read the last time, so one may be missing. */
  isOffline: boolean
  /** Those that wait for an answer, the oldest first. */
  newOrders: StoreWork[]
  /** Those with something that the customer wrote and nobody has read. */
  unread: StoreWork[]
  /** Somebody looks at this chat, so its messages make no sound. Returns what ends it. */
  watchChat(id: string): () => void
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

/** An answer to a prescription ends the ringing, and its quote may take a while. */
export const isRinging = (work: StoreWork) => workTab(work) === 'new' && (work.kind === 'order' || work.firstReplyAt === null)

/** Watches the orders and the prescriptions of the store on every page of the dashboard, and rings until each new one is answered. A message in a chat is heard once. */
export function ReceptionProvider({ storeId, children }: { storeId: string; children: ReactNode }) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: orders = NONE, isError: isOffline } = useQuery(openOrdersQuery(client, storeId))
  const newOrders = useMemo(() => orders.filter((order) => workTab(order) === 'new'), [orders])
  const unread = useMemo(() => orders.filter((order) => order.unread > 0), [orders])
  const sound = useSound()
  const { isOn: isReceiving, ring, hush } = sound

  useEffect(
    () => {
      const read = (queryKey: readonly string[]) => () => void queryClient.invalidateQueries({ queryKey })
      return watchOrders(client, storeId, read(ORDERS_KEY), read(CHAT_KEY))
    },
    [client, queryClient, storeId],
  )

  const mustRing = isReceiving && newOrders.some(isRinging)
  useEffect(() => {
    if (mustRing) ring()
    else hush()
  }, [mustRing, ring, hush])

  const watched = useRef<string | null>(null)
  const watchChat = useCallback((id: string) => {
    watched.current = id
    return () => {
      if (watched.current === id) watched.current = null
    }
  }, [])
  /** What was unread the last time. Null until the first answer, which brings nothing new. */
  const heard = useRef<Map<string, number> | null>(null)
  const { chime } = sound
  useEffect(() => {
    if (orders === NONE) return
    const before = heard.current
    heard.current = new Map(orders.map(({ id, unread }) => [id, unread]))
    if (!before) return
    const isLookedAt = (id: string) => id === watched.current && document.visibilityState === 'visible'
    const hasMessage = orders.some(({ id, unread }) => unread > (before.get(id) ?? 0) && !isLookedAt(id))
    // It would be lost in the ringing.
    if (hasMessage && !mustRing) chime()
  }, [orders, mustRing, chime])

  const value = useMemo<Reception>(
    () => ({
      isReceiving,
      isOffline,
      newOrders,
      unread,
      watchChat,
      async start() {
        await sound.start()
      },
    }),
    [isReceiving, isOffline, newOrders, unread, watchChat, sound],
  )
  return <ReceptionContext value={value}>{children}</ReceptionContext>
}
