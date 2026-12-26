import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { openComplaint, orderActionsQuery, reviewOrder } from './feedback'
import { createStubClient } from './stub-client'

it('rates the store, and the driver only if somebody did', async () => {
  const { client, calls } = createStubClient({ status: 204 })
  await reviewOrder(client, { orderId: 'o', storeStars: 4, driverStars: null, comment: '' })
  await reviewOrder(client, { orderId: 'o', storeStars: 4, driverStars: 5, comment: 'تحفة' })
  expect(calls.map(({ path, body }) => [path, body])).toEqual([
    ['rpc/review_order', { p_order_id: 'o', p_store_stars: 4, p_comment: '' }],
    ['rpc/review_order', { p_order_id: 'o', p_store_stars: 4, p_comment: 'تحفة', p_driver_stars: 5 }],
  ])
})

it('reports a problem', async () => {
  const { client, calls } = createStubClient({ body: 'complaint-1' })
  await openComplaint(client, { orderId: 'o', kind: 'missing_item', description: 'الليمون مجاش', photos: ['complaint_photo/a.webp'] })
  expect(calls).toMatchObject([
    { path: 'rpc/open_complaint', body: { p_order_id: 'o', p_kind: 'missing_item', p_description: 'الليمون مجاش', p_photos: ['complaint_photo/a.webp'] } },
  ])
})

it.each([
  ['what the database allows', [{ can_review: true, can_complain: false }], { canReview: true, canComplain: false }],
  ['nothing for an order of somebody else', [], { canReview: false, canComplain: false }],
])('reads %s', async (_, body, actions) => {
  const { client, calls } = createStubClient({ body })
  await expect(new QueryClient().fetchQuery(orderActionsQuery(client, 'o'))).resolves.toEqual(actions)
  expect(calls).toMatchObject([{ path: 'rpc/order_actions', body: { p_order_id: 'o' } }])
})
