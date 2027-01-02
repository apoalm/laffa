import type { NotificationDetails } from '@laffa/shared'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { type LaffaClient, requireUser, send } from './client'

// What stands under the bell of whoever is signed in. RLS lets nobody read a line of somebody else, and the filter says whose
// lines a page means: another tab may have signed in with another account.

export const NOTIFICATIONS_KEY = ['notifications']

/** More than the bell counts. */
export const UNREAD_LIMIT = 100
const PAGE_SIZE = 30

export type UnreadItem = {
  id: number
  kind: string
  /** The order, the request, or whatever else it is about. */
  subjectId: string | null
}
export type BellItem = UnreadItem & {
  details: NotificationDetails
  at: string
  isNew: boolean
}

/** What is new, the newest first. The client is asked for when it is needed: every page has the bell, and Supabase is large. */
export function unreadNotificationsQuery(getClient: () => LaffaClient | Promise<LaffaClient>, userId: string) {
  return queryOptions({
    queryKey: [...NOTIFICATIONS_KEY, 'unread', userId],
    async queryFn(): Promise<UnreadItem[]> {
      const client = await getClient()
      const { data } = await send(
        client.from('notifications').select('id, kind, subject_id').eq('profile_id', userId).is('read_at', null).order('id', { ascending: false }).limit(UNREAD_LIMIT),
      )
      return (data ?? []).map((row) => ({ id: row.id, kind: row.kind, subjectId: row.subject_id }))
    },
    // A device that gets notifications hears of it at once. For everybody else this is soon enough.
    refetchInterval: 60_000,
    staleTime: 10_000,
  })
}

/** Everything of the last month, the newest first. */
export function notificationsQuery(client: LaffaClient, userId: string) {
  return infiniteQueryOptions({
    queryKey: [...NOTIFICATIONS_KEY, 'list', userId],
    async queryFn({ pageParam }): Promise<BellItem[]> {
      let request = client.from('notifications').select('id, kind, subject_id, details, created_at, read_at').eq('profile_id', userId)
      if (pageParam !== null) request = request.lt('id', pageParam)
      const { data } = await send(request.order('id', { ascending: false }).limit(PAGE_SIZE))
      return (data ?? []).map((row) => ({
        id: row.id,
        kind: row.kind,
        subjectId: row.subject_id,
        // private.push_values writes nothing else.
        details: row.details as NotificationDetails,
        at: row.created_at,
        isNew: row.read_at === null,
      }))
    },
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length < PAGE_SIZE ? null : (last.at(-1)?.id ?? null)),
  })
}

/** They have seen a line and everything before it, or these lines. */
export async function readNotifications(client: LaffaClient, userId: string, what: { until: number } | { ids: readonly number[] }): Promise<void> {
  await requireUser(client, userId)
  await send(client.rpc('read_notifications', 'until' in what ? { p_until: what.until } : { p_ids: [...what.ids] }))
}
