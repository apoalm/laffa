import { type BellItem, NOTIFICATIONS_KEY, readNotifications, type UnreadItem, unreadNotificationsQuery } from '@laffa/api'
import { type AppRole, getAccessDecision, isNewsOfOrder, roleHome, type SessionProfile, type Surface } from '@laffa/shared'
import { type InfiniteData, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useLocation } from '@tanstack/react-router'
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'

import { type Site, useSite } from '../site'

/** A line and everything before it, or these lines. */
type Seen = { until: number } | { ids: readonly number[] }

export type Notifications = {
  /** The page of the notifications, or null for somebody without a bell. */
  path: string | null
  userId: string | null
  role: AppRole | null
  /** How many are new. */
  count: number
  unread: readonly UnreadItem[]
  /** They have seen them. Never rejects. */
  read(what: Seen): Promise<void>
}

const NOTHING: readonly UnreadItem[] = []
// A page without the provider, such as in its own tests, has no bell.
const NotificationsContext = createContext<Notifications>({ path: null, userId: null, role: null, count: 0, unread: NOTHING, read: async () => {} })
export const useNotifications = () => useContext(NotificationsContext)

/** Where the bell leads on a phone. Null for a guest, and for an account that cannot work here. */
export function bellPath(surface: Surface, profile: SessionProfile | null): string | null {
  if (!profile || getAccessDecision(surface, profile) !== 'ok') return null
  return profile.role === 'customer' ? '/notifications' : `${roleHome(profile.role)}/notifications`
}

const root = getRouteApi('__root__')
/** Supabase is large, and a guest does not need it for this. */
const clientOf = async (site: Site) => (await import('../lib/supabase.browser')).getBrowserClient(site.supabase())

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
  const { data: unread = NOTHING, dataUpdatedAt } = useQuery({ ...unreadNotificationsQuery(() => clientOf(site), userId ?? ''), enabled: userId !== null })

  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const listen = ({ data }: MessageEvent<{ type?: unknown } | null>) => {
      if (data?.type === 'laffa-new') void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
    }
    worker?.addEventListener('message', listen)
    return () => worker?.removeEventListener('message', listen)
  }, [queryClient])

  const value = useMemo<Notifications>(
    () => ({
      path, userId, role, unread,
      count: unread.length,
      async read(what) {
        if (!userId) return
        const { queryKey } = unreadNotificationsQuery(() => clientOf(site), userId)
        const isSeen = ({ id }: UnreadItem) => ('until' in what ? id <= what.until : what.ids.includes(id))
        // An answer that is on its way does not know of this yet.
        await queryClient.cancelQueries({ queryKey })
        // It is as old as before: whoever waits for a newer answer still does.
        const updatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt
        queryClient.setQueryData<UnreadItem[]>(queryKey, (items) => items?.filter((item) => !isSeen(item)), { updatedAt })
        // The list that is opened the next time begins with what is known now.
        queryClient.setQueryData<InfiniteData<BellItem[]>>([...NOTIFICATIONS_KEY, 'list', userId], (list) =>
          list && { ...list, pages: list.pages.map((items) => items.map((item) => (item.isNew && isSeen(item) ? { ...item, isNew: false } : item))) },
        )
        try {
          await readNotifications(await clientOf(site), userId, what)
        } catch {
          void queryClient.invalidateQueries({ queryKey })
        }
      },
    }),
    [path, userId, role, unread, site, queryClient],
  )

  // Whoever comes to the page of an order reads all about it. What comes while they stay is read as far as the page shows it
  // by itself: the answer to a complaint is not read again there.
  const visit = useRef({ openId: null as string | null, userId: null as string | null, since: 0, isRead: false })
  useEffect(() => {
    visit.current = { openId, userId, since: Date.now(), isRead: false }
    // What is known may be a minute old.
    if (openId && userId) void queryClient.invalidateQueries({ queryKey: [...NOTIFICATIONS_KEY, 'unread', userId] })
  }, [openId, userId, queryClient])
  const { read } = value
  useEffect(() => {
    if (!openId || !isVisible || dataUpdatedAt < visit.current.since) return
    const about = unread.filter((item) => (visit.current.isRead ? isNewsOfOrder(item, openId) : item.subjectId === openId))
    visit.current.isRead = true
    if (about.length > 0) void read({ ids: about.map(({ id }) => id) })
  }, [openId, isVisible, unread, dataUpdatedAt, read])

  return <NotificationsContext value={value}>{children}</NotificationsContext>
}
