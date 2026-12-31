import type { Database } from '@laffa/shared'
import { infiniteQueryOptions } from '@tanstack/react-query'

import { type LaffaClient, send } from './client'
import type { StoreReview } from './shop'

// Reviews for whom they are about, and for admins. What customers read is in shop.ts and services.ts.

export type ReviewKind = Database['public']['Enums']['review_kind']
/** An admin may have hidden it from customers. Its stars count all the same. */
export type OwnReview = StoreReview & { isHidden: boolean }

/** The key of the reviews that a partner or an admin reads. */
export const REVIEWS_KEY = ['reviews']
const PAGE_SIZE = 20
const COLUMNS = 'reviewer_name, stars, comment, reply, is_hidden, created_at'

/** Every review of a store or a craftsman, the newest first. `id` is the id of the store or of the craftsman. */
export function ownReviewsQuery(client: LaffaClient, kind: ReviewKind, id: string) {
  return infiniteQueryOptions({
    queryKey: [...REVIEWS_KEY, kind, id],
    async queryFn({ pageParam }): Promise<OwnReview[]> {
      const read = async () => {
        if (kind === 'store') {
          let request = client.from('store_reviews').select(`order_id, ${COLUMNS}`).eq('store_id', id)
          if (pageParam) request = request.lt('created_at', pageParam)
          const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
          return (data ?? []).map((row) => ({ ...row, id: row.order_id }))
        }
        let request = client.from('craftsman_reviews').select(`request_id, ${COLUMNS}`).eq('craftsman_id', id)
        if (pageParam) request = request.lt('created_at', pageParam)
        const { data } = await send(request.order('created_at', { ascending: false }).limit(PAGE_SIZE))
        return (data ?? []).map((row) => ({ ...row, id: row.request_id }))
      }
      return (await read()).map((row) => ({
        id: row.id, name: row.reviewer_name, stars: row.stars, comment: row.comment, reply: row.reply, isHidden: row.is_hidden, createdAt: row.created_at,
      }))
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.createdAt ?? null)),
  })
}

/** Once for a review. The second time is reply_exists. */
export async function replyToReview(client: LaffaClient, id: string, reply: string): Promise<void> {
  await send(client.rpc('reply_to_review', { p_id: id, p_reply: reply }))
}

/** For admins. */
export async function setReviewHidden(client: LaffaClient, kind: ReviewKind, id: string, isHidden: boolean): Promise<void> {
  await send(client.rpc('set_review_hidden', { p_kind: kind, p_id: id, p_hidden: isHidden }))
}
