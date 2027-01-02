import { QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { notificationsQuery, readNotifications, unreadNotificationsQuery } from './notifications'
import { createStubClient } from './stub-client'

const line = (id: number, more: object = {}) => ({
  id, kind: 'order_new', subject_id: 'x', details: { number: 7 }, created_at: '2027-01-02T12:00:00+00:00', read_at: null, ...more,
})
const queryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

it('asks for what is new to this account, the newest first, and never for more than the bell can count', async () => {
  const { client, calls } = createStubClient({ body: [{ id: 9, kind: 'order_new', subject_id: 'x' }, { id: 4, kind: 'reward', subject_id: null }] })
  const query = unreadNotificationsQuery(() => client, 'user-1')
  expect(await queryClient().fetchQuery(query)).toEqual([{ id: 9, kind: 'order_new', subjectId: 'x' }, { id: 4, kind: 'reward', subjectId: null }])
  expect(calls).toMatchObject([{ path: 'notifications', query: { profile_id: 'eq.user-1', read_at: 'is.null', order: 'id.desc', limit: '100' } }])
  expect(query.queryKey).toEqual(['notifications', 'unread', 'user-1'])
  expect(query).toMatchObject({ refetchInterval: 60_000, staleTime: 10_000 })
  expect(query).not.toHaveProperty('refetchIntervalInBackground')
})

it('reads the list thirty at a time, and goes on from the last line, whatever came in between', async () => {
  const pages = [Array.from({ length: 30 }, (_, i) => line(100 - i, i === 0 ? {} : { read_at: '2027-01-02T12:05:00+00:00' })), [line(70, { subject_id: null, details: {} })]]
  const { client, calls } = createStubClient((call) => ({ body: call.query.id === 'lt.71' ? pages[1] : pages[0] }))
  const query = notificationsQuery(client, 'user-1')
  const { pages: [first, second], pageParams } = await queryClient().fetchInfiniteQuery({ ...query, pages: 2 })
  expect(first).toHaveLength(30)
  expect(first![0]).toEqual({ id: 100, kind: 'order_new', subjectId: 'x', details: { number: 7 }, at: '2027-01-02T12:00:00+00:00', isNew: true })
  expect(first![1]).toMatchObject({ id: 99, isNew: false })
  expect(second).toEqual([{ id: 70, kind: 'order_new', subjectId: null, details: {}, at: '2027-01-02T12:00:00+00:00', isNew: true }])
  expect(pageParams).toEqual([null, 71])
  expect(calls[0]).toMatchObject({ path: 'notifications', query: { profile_id: 'eq.user-1', order: 'id.desc', limit: '30' } })
  expect(calls[0]!.query).not.toHaveProperty('id')
  expect(query.getNextPageParam(second!, [first!, second!], 71, [null, 71])).toBeNull()
  expect(query.queryKey).toEqual(['notifications', 'list', 'user-1'])
})

it('says what was seen: a line and all before it, or some lines', async () => {
  const { client, calls } = createStubClient()
  await readNotifications(client, 'user-1', { until: 7 })
  await readNotifications(client, 'user-1', { ids: [1, 2] })
  expect(calls).toMatchObject([
    { path: 'rpc/read_notifications', body: { p_until: 7 } },
    { path: 'rpc/read_notifications', body: { p_ids: [1, 2] } },
  ])
  expect(calls.map(({ body }) => Object.keys(body as object))).toEqual([['p_until'], ['p_ids']])
})

it('says nothing for somebody else who signed in meanwhile', async () => {
  const { client, calls } = createStubClient({}, 'user-2')
  await expect(readNotifications(client, 'user-1', { until: 7 })).rejects.toMatchObject({ code: 'not_authenticated' })
  expect(calls).toEqual([])
})
