import { ADDRESSES_KEY, MY_ORDERS_KEY, PLACES_KEY, requestPrescription, SHOP_KEY } from '@laffa/api'
import { type AddressValues, AppError } from '@laffa/shared'
import { newId } from '@laffa/web-core/lib/new-id'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { addressDraft } from '../address/address-draft'
import { useSaveAddress } from '../address/use-addresses'

export type NewRequest = {
  userId: string
  storeId: string
  photos: readonly string[]
  note: string
  /** The id of a saved one, or a new one. */
  address: string | AddressValues
}

type Options = { onSent(id: string): void; /** Before the request itself, which may still fail. */ onAddressSaved(id: string): void }

/** Sends a prescription. After an answer that got lost, the same one again is not another one. */
export function useSend({ onSent, onAddressSaved }: Options) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const saveNew = useSaveAddress()
  const last = useRef<{ content: string; requestId: string }>(undefined)
  const isRunning = useRef(false)

  const mutation = useMutation({
    async mutationFn({ userId, address, ...request }: NewRequest) {
      let addressId = address
      if (typeof addressId !== 'string') {
        addressId = (await saveNew(userId, addressId)).id
        addressDraft.clear()
        onAddressSaved(addressId)
      }
      const content = JSON.stringify([userId, addressId, request])
      if (last.current?.content !== content) last.current = { content, requestId: newId() }
      return requestPrescription(client, { ...request, userId, addressId, requestId: last.current.requestId })
    },
    onSuccess(id) {
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      onSent(id)
    },
    // The button waits for these, so that the page already says what is wrong.
    async onError(error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      const old: (readonly unknown[])[] = []
      if (code === 'store_closed' || code === 'store_not_available') old.push(SHOP_KEY)
      if (code === 'address_not_found' || code === 'zone_not_available') old.push(ADDRESSES_KEY, PLACES_KEY)
      await Promise.all(old.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    },
    onSettled: () => void (isRunning.current = false),
  })
  return {
    send(request: NewRequest) {
      // Two presses in one moment are one.
      if (isRunning.current) return
      isRunning.current = true
      mutation.mutate(request)
    },
    isPending: mutation.isPending,
    error: mutation.isPending ? null : mutation.error,
  }
}
