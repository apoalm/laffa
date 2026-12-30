import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { ownReviewsQuery, replyToReview, setReviewHidden } from './reviews'
import { createStubClient } from './stub-client'

const row = { reviewer_name: 'سارة', stars: 5, comment: 'تمام', reply: null, is_hidden: true, created_at: '2026-12-29T10:00:00Z' }
const REVIEW = { name: 'سارة', stars: 5, comment: 'تمام', reply: null, isHidden: true, createdAt: '2026-12-29T10:00:00Z' }

it.each([
  ['store', 'store_reviews', { order_id: 'o' }, 'store_id', 'o'],
  ['craftsman', 'craftsman_reviews', { request_id: 'r' }, 'craftsman_id', 'r'],
] as const)('reads the reviews of a %s, hidden ones too', async (kind, path, key, column, id) => {
  const { client, calls } = createStubClient({ body: [{ ...row, ...key }] })
  const data = await new QueryClient().fetchInfiniteQuery(ownReviewsQuery(client, kind, 'x'))
  expect(data.pages[0]).toEqual([{ ...REVIEW, id }])
  expect(calls[0]).toMatchObject({ path, query: { [column]: 'eq.x', order: 'created_at.desc', limit: '20' } })
  expect(calls[0]?.query.is_hidden).toBeUndefined()
})

it('answers one, and hides one', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await replyToReview(client, 'r', 'شكرًا')
  await setReviewHidden(client, 'craftsman', 'r', true)
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/reply_to_review', { p_id: 'r', p_reply: 'شكرًا' }], ['rpc/set_review_hidden', { p_kind: 'craftsman', p_id: 'r', p_hidden: true }],
  ])
})
