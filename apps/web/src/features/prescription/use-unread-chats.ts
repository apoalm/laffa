import { unreadChatsQuery } from '@laffa/api'
import { getBrowserClient } from '@laffa/web-core/lib/supabase.browser'
import { useSite } from '@laffa/web-core/site'
import { useQuery } from '@tanstack/react-query'

import { useCustomer } from '../account/use-customer'

/** How much pharmacies wrote that the customer has not seen. Also on pages that the server renders, which it leaves out. */
export function useUnreadChats(): number {
  const site = useSite()
  const { customer } = useCustomer()
  const { data } = useQuery({
    ...unreadChatsQuery(() => getBrowserClient(site.supabase()), customer?.id ?? ''),
    enabled: customer !== null,
    // Every page has the menu, and few of them bring something new.
    staleTime: 30_000,
  })
  return data?.unread ?? 0
}
