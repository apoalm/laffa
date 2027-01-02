import { type BellItem, NOTIFICATIONS_KEY, readNotifications, type UnreadItem, unreadNotificationsQuery } from '@laffa/api'
import { type AppRole, getAccessDecision, isNewsOfOrder, roleHome, type SessionProfile, type Surface } from '@laffa/shared'
import { type InfiniteData, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useLocation } from '@tanstack/react-router'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'

import { getBrowserClient } from '../lib/supabase.browser'
import { useSite } from '../site'

/** A line and everything before it, or these lines. */
type Seen = { until: number } | { ids: readonly number[] }

export type Notifications = {
  /** The page of the notifications, or null for somebody without a bell. */
  path: string | null
  userId: string | null
  role: AppRole | null
  /** How many are new. */
  count: number
  /** The newest first. */
  unread: readonly UnreadItem[]
  /** When the last answer came, also if it brought nothing. */
  checkedAt: number
  /** They have seen them. Never rejects. */
  read(what: Seen): Promise<void>
}

const NOTHING: readonly UnreadItem[] = []
// A page without the provider, such as in its own tests, has no bell.
const NotificationsContext = createContext<Notifications>({ path: null, userId: null, role: null, count: 0, unread: NOTHING, checkedAt: 0, read: async () => {} })
export const useNotifications = () => useContext(NotificationsContext)

/** Where the bell leads on a phone. Null for a guest, and for an account that cannot work here. */
export function bellPath(surface: Surface, profile: SessionProfile | null): string | null {
  if (!profile || getAccessDecision(surface, profile) !== 'ok') return null
  return profile.role === 'customer' ? '/notifications' : `${roleHome(profile.role)}/notifications`
}

const root = getRouteApi('__root__')

/** An order, a prescription or a request for a craftsman has its id in the address of its page, on both sites. */
const ID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i

function watchVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const useIsVisible = () => useSyncExternalStore(watchVisibility, () => document.visibilityState === 'visible', () => false)

/**
 * Knows what is new for whoever is signed in. Once around the pages of a site and not in the bell: the page of an order has
 * no bell on a phone, and still counts as having read about it.
 */
export function NotificationsProvider({ children }: { children?: ReactNode }) {
  const site = useSite()
  const queryClient = useQueryClient()
  const profile = root.useRouteContext({ select: ({ bootstrap }) => bootstrap?.profile ?? null })
  const path = bellPath(site.surface, profile)
  const userId = path && profile ? profile.id : null
  const role = path && profile ? profile.role : null
  const openId = useLocation({ select: ({ pathname }) => ID.exec(pathname)?.[0] ?? null })
  const isVisible = useIsVisible()
  const { data: unread = NOTHING, dataUpdatedAt } = useQuery({
    // A server that renders the page has no client.
    ...unreadNotificationsQuery(() => getBrowserClient(site.supabase()), userId ?? ''),
    enabled: userId !== null,
  })

  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const listen = ({ data }: MessageEvent<{ type?: unknown } | null>) => {
      // A list that is open asks again once it knows of something newer.
      if (data?.type === 'laffa-new') void queryClient.invalidateQueries({ queryKey: [...NOTIFICATIONS_KEY, 'unread'] })
    }
    worker?.addEventListener('message', listen)
    return () => worker?.removeEventListener('message', listen)
  }, [queryClient])

  const read = useCallback(
    async (what: Seen) => {
      if (!userId) return
      const client = getBrowserClient(site.supabase())
      const queryKey = [...NOTIFICATIONS_KEY, 'unread', userId]
      const isSeen = ({ id }: UnreadItem) => ('until' in what ? id <= what.until : what.ids.includes(id))
      // An answer that is on its way does not know of this yet, so it is asked for once more.
      let isOld = queryClient.getQueryState(queryKey)?.fetchStatus === 'fetching'
      await queryClient.cancelQueries({ queryKey })
      // What is known is as old as before: whoever waits for a newer answer still does.
      const updatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt
      queryClient.setQueryData<UnreadItem[]>(queryKey, (items) => items?.filter((item) => !isSeen(item)), { updatedAt })
      // The list that is opened the next time begins with what is known now. One that stays as it is must not be written:
      // that would count as an answer, and take away that the last one failed.
      const isNews = (item: BellItem) => item.isNew && isSeen(item)
      queryClient.setQueryData<InfiniteData<BellItem[]>>([...NOTIFICATIONS_KEY, 'list', userId], (list) =>
        list?.pages.flat().some(isNews)
          ? { ...list, pages: list.pages.map((items) => items.map((item) => (isNews(item) ? { ...item, isNew: false } : item))) }
          : undefined,
      )
      try {
        await readNotifications(client, userId, what)
      } catch {
        isOld = true
      }
      if (isOld) void queryClient.invalidateQueries({ queryKey })
    },
    [userId, site, queryClient],
  )
  const value = useMemo<Notifications>(
    () => ({ path, userId, role, unread, count: unread.length, checkedAt: dataUpdatedAt, read }),
    [path, userId, role, unread, dataUpdatedAt, read],
  )

  // Whoever comes to the page of an order reads all about it. What comes while they stay is read as far as the page shows it
  // by itself: the answer to a complaint is not read again there.
  const visit = useRef({ since: 0, isRead: false, told: new Set<number>() })
  useEffect(() => {
    visit.current = { since: Date.now(), isRead: false, told: new Set() }
    // What is known may be a minute old.
    if (openId && userId) void queryClient.invalidateQueries({ queryKey: [...NOTIFICATIONS_KEY, 'unread', userId] })
  }, [openId, userId, queryClient])
  useEffect(() => {
    if (!openId || !isVisible || dataUpdatedAt < visit.current.since) return
    const { isRead, told } = visit.current
    // Told once in a visit: a database that cannot write would bring them back again and again.
    const ids = unread.filter((item) => !told.has(item.id) && (isRead ? isNewsOfOrder(item, openId) : item.subjectId === openId)).map(({ id }) => id)
    visit.current.isRead = true
    ids.forEach((id) => told.add(id))
    if (ids.length > 0) void read({ ids })
  }, [openId, isVisible, unread, dataUpdatedAt, read])

  return <NotificationsContext value={value}>{children}</NotificationsContext>
}
