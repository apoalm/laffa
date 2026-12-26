import { ADDRESSES_KEY, findOrderByRequest, isOnItsWay, MY_ORDERS_KEY, placeOrder, PLACES_KEY, QUOTE_KEY, quoteQuery, storeQuery } from '@laffa/api'
import { type AddressValues, AppError, type AppErrorCode, type Cart, toQuoteItems } from '@laffa/shared'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { clearDraft } from '../address/address-draft'
import { useSaveAddress } from '../address/use-addresses'
import { cartActions } from './cart-store'
import { forgetSent, lastSent, rememberSent } from './sent-request'

export type NewOrder = {
  userId: string
  cart: NonNullable<Cart>
  /** The id of a saved one, or a new one. */
  address: string | AddressValues
  zoneId: number
  /** What the customer sees and agrees to. */
  totalCents: number
}
/** The order with the price that the database asks for now. */
export type PriceChange = { order: NewOrder; nowCents: number }

/** With the cart as it was sent. */
type Result = { orderId: string; cart: NonNullable<Cart> } | { change: PriceChange }

/** For this long, a cart of the same store is another try and not another order. */
const SAME_ORDER_MS = 30 * 60_000

const codeOf = (error: unknown): AppErrorCode => (error instanceof AppError ? error.code : 'unknown')
/** The order may have got through even so. */
const isUnsure = (code: AppErrorCode) => code === 'network' || code === 'unknown'

type Options = {
  onSent(orderId: string): void
  /** Before the order itself, which may still fail. */
  onAddressSaved(id: string): void
}

/** Sends an order. However it goes, the customer never pays another price than they saw, and never twice. */
export function usePlaceOrder({ onSent, onAddressSaved }: Options) {
  const client = useSupabase()
  const publicClient = usePublicClient()
  const queryClient = useQueryClient()
  const [isUnsent, setIsUnsent] = useState(false)
  const [change, setChange] = useState<PriceChange | null>(null)
  const saveNew = useSaveAddress()
  const isRunning = useRef(false)
  const [sentId, setSentId] = useState<string | null>(null)

  async function send(order: NewOrder): Promise<Result> {
    const { userId } = order
    let { cart } = order
    setIsUnsent(false)
    setSentId(cart.requestId)
    const lost = lastSent(userId)
    if (lost) {
      const found = await findOrderByRequest(client, userId, lost.requestId)
      const isUnchanged = lost.requestId === cart.requestId
      const isAnotherTry = isUnchanged || (lost.storeId === cart.storeId && Date.now() - lost.at < SAME_ORDER_MS)
      if (found && isAnotherTry && isOnItsWay(found.status)) return { orderId: found.id, cart }
      forgetSent()
      if (found && isUnchanged) {
        // That order is over, and the database would answer with it again.
        cart = cartActions.renew(cart)
        setSentId(cart.requestId)
      }
    }

    let addressId = order.address
    if (typeof addressId !== 'string') {
      try {
        addressId = (await saveNew(userId, addressId)).id
      } catch (error) {
        setIsUnsent(true)
        throw error
      }
      clearDraft()
      onAddressSaved(addressId)
    }

    const { storeId, requestId, note } = cart
    const items = toQuoteItems(cart)
    rememberSent(userId, { requestId, storeId })
    try {
      const orderId = await placeOrder(client, { userId, requestId, storeId, items, addressId, note, totalCents: order.totalCents })
      return { orderId, cart }
    } catch (error) {
      const code = codeOf(error)
      if (!isUnsure(code)) forgetSent()
      if (code !== 'price_changed') throw error
      const quote = await queryClient.fetchQuery({ ...quoteQuery(publicClient, { storeId, items, zoneId: order.zoneId }), staleTime: 0 })
      const isFine = quote.state === 'open' && !quote.isBelowMin && !quote.isOverMax && quote.lines.every(({ problem }) => problem === null)
      // Otherwise the page says what is wrong, or the price is the old one again.
      if (!isFine || quote.totalCents === order.totalCents) throw error
      return { change: { order: { ...order, cart, address: addressId }, nowCents: quote.totalCents } }
    }
  }

  const mutation = useMutation({
    mutationFn: send,
    onSuccess(result) {
      if ('change' in result) return setChange(result.change)
      forgetSent()
      cartActions.takeOut(result.cart)
      clearDraft()
      void queryClient.invalidateQueries({ queryKey: MY_ORDERS_KEY })
      onSent(result.orderId)
    },
    // The button waits for these, so that the page already says what is wrong.
    async onError(error, { cart }) {
      const code = codeOf(error)
      if (isUnsure(code)) return
      const old: (readonly unknown[])[] = [QUOTE_KEY]
      if (code === 'store_closed') old.push(storeQuery(publicClient, cart.storeId).queryKey)
      if (code === 'address_not_found' || code === 'zone_not_available') old.push(ADDRESSES_KEY, PLACES_KEY)
      await Promise.all(old.map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    },
    // Two presses in one moment are one.
    onSettled: () => void (isRunning.current = false),
  })

  return {
    place(order: NewOrder) {
      if (isRunning.current) return
      isRunning.current = true
      setChange(null)
      mutation.mutate(order)
    },
    isPending: mutation.isPending,
    problem: mutation.isError ? codeOf(mutation.error) : null,
    /** The answer got lost, and the order may be there. */
    isUnsure: mutation.isError && isUnsure(codeOf(mutation.error)) && !isUnsent,
    /** The number of the cart that failed. The problem says nothing about a later one. */
    failedId: mutation.isError ? sentId : null,
    reset: mutation.reset,
    change,
    dropChange: () => setChange(null),
  }
}

export type PlaceOrder = ReturnType<typeof usePlaceOrder>
