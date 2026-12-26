import type { ComplaintValues } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import { MY_ORDERS_KEY } from './my-orders'

// What a customer says about an order after the delivery.

export type NewReview = { orderId: string; storeStars: number; /** Null if they did not rate the driver. */ driverStars: number | null; comment: string }

/** Once for an order. The second time is already_reviewed. */
export async function reviewOrder(client: LaffaClient, { orderId, storeStars, driverStars, comment }: NewReview): Promise<void> {
  await send(
    client.rpc('review_order', {
      p_order_id: orderId, p_store_stars: storeStars, p_comment: comment, ...(driverStars !== null && { p_driver_stars: driverStars }),
    }),
  )
}

/** One at a time for an order. While there is another one it is complaint_exists. */
export async function openComplaint(client: LaffaClient, { orderId, kind, description, photos }: ComplaintValues & { orderId: string }): Promise<void> {
  await send(client.rpc('open_complaint', { p_order_id: orderId, p_kind: kind, p_description: description, p_photos: photos }))
}

export type OrderActions = { canReview: boolean; canComplain: boolean }

/** What can still be said about an order. The times are settings that customers do not read. */
export function orderActionsQuery(client: LaffaClient, orderId: string) {
  return queryOptions({
    queryKey: [...MY_ORDERS_KEY, 'actions', orderId],
    async queryFn(): Promise<OrderActions> {
      const { data } = await send(client.rpc('order_actions', { p_order_id: orderId }))
      const actions = data?.[0]
      return { canReview: actions?.can_review ?? false, canComplain: actions?.can_complain ?? false }
    },
  })
}
