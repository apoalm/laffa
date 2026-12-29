import {
  acceptQuote, ADDRESSES_KEY, declineQuote, MY_ORDERS_KEY, type MyPrescription, PLACES_KEY, prescriptionPriceQuery, QUOTE_KEY, SHOP_KEY, WALLET_KEY,
} from '@laffa/api'
import { AppError, type AppErrorCode } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import type { Summed } from '../cart/cart-summary'

/** The address is gone, or nobody delivers there any more. Once the page knows, it asks for another one. */
const isAboutPlace = (code: AppErrorCode | null) => code === 'zone_not_available' || code === 'address_not_found'

const codeOf = (error: unknown): AppErrorCode => (error instanceof AppError ? error.code : 'unknown')

/** `quotedAt` names the quote that they answered: what went wrong with it says nothing about the next one. */
type Answer = { quotedAt: string } & ({ kind: 'decline' } | { kind: 'accept'; addressId: string; totalCents: number; walletCents: number })

/** What the quote of a pharmacy costs this customer, and their answer to it. The coupon is not the one of their cart. */
export function useQuote({ id, quotedAt }: MyPrescription, addressId: string | null) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const [couponCode, setCouponCode] = useState<string | null>(null)
  const [usesWallet, setUsesWallet] = useState(false)
  const quoteName = quotedAt ?? ''

  const price = useQuery({
    ...prescriptionPriceQuery(client, { id, quotedAt: quoteName, addressId: addressId ?? '', couponCode, usesWallet }),
    enabled: addressId !== null && quotedAt !== null,
    // The numbers of another quote say nothing about this one.
    placeholderData: (last, lastQuery) => (lastQuery?.queryKey[3] === quoteName ? last : undefined),
    // Its time ends and pharmacies close while the page is open.
    refetchInterval: 60_000,
  })

  const isPlaceGone = price.isError && isAboutPlace(codeOf(price.error))
  useEffect(() => {
    if (!isPlaceGone) return
    void queryClient.invalidateQueries({ queryKey: ADDRESSES_KEY })
    void queryClient.invalidateQueries({ queryKey: PLACES_KEY })
  }, [isPlaceGone, price.errorUpdatedAt, queryClient])

  const answer = useMutation({
    mutationFn: (given: Answer) =>
      given.kind === 'decline'
        ? declineQuote(client, id, given.quotedAt)
        : acceptQuote(client, { id, quotedAt: given.quotedAt, couponCode, addressId: given.addressId, totalCents: given.totalCents, walletCents: given.walletCents }),
    // Also after a failure: the answer may have got lost, or the pharmacy was faster. The buttons wait until the page shows it.
    async onSettled(_, error) {
      const old: (readonly unknown[])[] = [MY_ORDERS_KEY, WALLET_KEY]
      const code = error ? codeOf(error) : null
      if (code) old.push([...QUOTE_KEY, 'prescription', id])
      if (code === 'store_closed' || code === 'store_not_available') old.push(SHOP_KEY)
      if (isAboutPlace(code)) old.push(ADDRESSES_KEY, PLACES_KEY)
      await Promise.all(old.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    },
  })

  const problem = answer.isError && !answer.isPending && answer.variables.quotedAt === quoteName ? codeOf(answer.error) : null
  const isOver = problem === 'quote_expired' || (price.isError && codeOf(price.error) === 'quote_expired')
  const quote = price.data
  const isOld = price.isPlaceholderData || price.isError
  const summed: Summed = {
    quote,
    laffa: quote ?? null,
    dueCents: quote?.cashDueCents ?? 0,
    isOld,
    isGone: false,
    failure: price.isError && !isOver ? { error: price.error, isRetrying: price.isFetching, onRetry: () => void price.refetch() } : null,
  }
  return {
    summed,
    price: quote,
    isOld,
    isLoading: price.isPending || price.isPlaceholderData,
    couponCode,
    setCouponCode,
    usesWallet,
    setUsesWallet,
    /** The time of the quote is over, also while the database has not written it down. */
    isOver,
    problem,
    accept() {
      if (addressId === null || !quote || isOld) return
      answer.mutate({ kind: 'accept', quotedAt: quoteName, addressId, totalCents: quote.cashDueCents, walletCents: quote.walletCents })
    },
    decline: () => answer.mutate({ kind: 'decline', quotedAt: quoteName }),
    isAccepting: answer.isPending && answer.variables.kind === 'accept',
    isDeclining: answer.isPending && answer.variables.kind === 'decline',
  }
}
