import { CHAT_KEY, MY_ORDERS_KEY, watchMyOrders } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

/** Reads the orders again when one of them changes. Only while something is on its way: nothing else will change. */
export function useLiveOrders(userId: string, isOn: boolean) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!isOn) return
    const read = (queryKey: readonly string[]) => () => void queryClient.invalidateQueries({ queryKey })
    return watchMyOrders(client, userId, read(MY_ORDERS_KEY), read(CHAT_KEY))
  }, [client, queryClient, userId, isOn])
}
