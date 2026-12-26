import { type Address, ADDRESSES_KEY, addressesQuery, saveAddress } from '@laffa/api'
import type { AddressValues } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'

/** Not on the server: it has no client of a customer. */
export const useAddresses = (userId: string) => useQuery(addressesQuery(useSupabase(), userId))

/** The page knows the saved address at once, as the first of the list. */
export function useSaveAddress() {
  const client = useSupabase()
  const queryClient = useQueryClient()
  return async (userId: string, values: AddressValues, id?: string): Promise<Address> => {
    const saved = await saveAddress(client, userId, values, id)
    // An answer on its way is older than this.
    await queryClient.cancelQueries({ queryKey: ADDRESSES_KEY })
    queryClient.setQueryData(addressesQuery(client, userId).queryKey, (old) => old && [saved, ...old.filter((one) => one.id !== saved.id)])
    return saved
  }
}
