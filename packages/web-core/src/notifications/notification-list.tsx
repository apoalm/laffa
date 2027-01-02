import { type BellItem, notificationsQuery } from '@laffa/api'
import { type AppRole, formatDate, notificationLook, notificationPath, type NotificationSign, notificationText, type NotificationTone, timeAgo } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { cn } from '@laffa/ui/lib/utils'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import {
  Bell, Bike, CircleCheck, CircleX, Clock, FileText, Gift, LoaderCircle, type LucideIcon, MessageCircle, MessageSquareWarning, ReceiptText, Store, Wallet, Wrench,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '../components/load-failed'
import { Loading } from '../components/loading'
import { openNews } from '../lib/open-news'
import { useSupabase } from '../lib/use-supabase'
import { useLocale } from '../locale/use-locale'
import { useNotifications } from './use-notifications'

const ICONS: Record<NotificationSign, LucideIcon> = {
  receipt: ReceiptText, store: Store, bike: Bike, check: CircleCheck, cross: CircleX, file: FileText, message: MessageCircle, wrench: Wrench,
  wallet: Wallet, gift: Gift, complaint: MessageSquareWarning, clock: Clock, bell: Bell,
}
const TONES: Record<NotificationTone, string> = {
  good: 'bg-teal-50 text-teal-700', bad: 'bg-red-50 text-red-700', waiting: 'bg-yellow-100 text-yellow-800', plain: 'bg-navy-50 text-navy-600',
}

/** The time, for "5 minutes ago". The list may stay open for long. */
function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function Line({ item, isNew, now, onOpen }: { item: BellItem; isNew: boolean; now: number; onOpen(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { tone, sign } = notificationLook(item.kind)
  // What it says is as old as the line: "ready in 20 minutes" was true then.
  const { title, body } = notificationText(item, locale, Date.parse(item.at))
  const ago = timeAgo(item.at, now)
  const Icon = ICONS[sign]
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'flex w-full cursor-pointer gap-3 px-4 py-3 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
          isNew && 'bg-orange-50',
        )}
      >
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', TONES[tone])}>
          <Icon aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span className={cn('min-w-0 wrap-anywhere', isNew ? 'font-extrabold' : 'font-semibold')}>
              {isNew && <span className="sr-only">{`${t('notifications.new')}: `}</span>}
              {title}
            </span>
            <span className="mt-1 shrink-0 text-caption font-normal text-muted-foreground">
              {ago ? t(`ago.${ago.unit}`, { count: ago.count }) : formatDate(item.at, locale)}
            </span>
          </span>
          <span className="block text-small text-muted-foreground">{body}</span>
        </span>
      </button>
    </li>
  )
}

type NotificationListProps = {
  /** A page of its own, where the lines stand on a card. Otherwise it fills what is around it. */
  isPage?: boolean
  onLeave?(): void
}

function Lines({ userId, role, isPage, onLeave }: NotificationListProps & { userId: string; role: AppRole }) {
  const { t } = useTranslation()
  const router = useRouter()
  const now = useNow()
  const { unread, checkedAt, read } = useNotifications()
  const { data, error, isFetching, isFetchedAfterMount, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery(
    notificationsQuery(useSupabase(), userId),
  )
  /** What was new at some moment since this opened. It counts as read by now, and still looks new. */
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set())
  const readUntil = useRef(0)
  const top = data?.pages[0]?.[0]?.id

  useEffect(() => {
    // The list of the last time comes first, and is no news. It stays if the new one does not come.
    if (!data || !top || !isFetchedAfterMount || error) return
    const news = data.pages.flat().filter(({ isNew }) => isNew)
    if (news.length > 0) setFresh((before) => new Set([...before, ...news.map(({ id }) => id)]))
    if (top <= readUntil.current) return
    readUntil.current = top
    void read({ until: top })
  }, [data, top, isFetchedAfterMount, error, read])

  const hasNewer = top !== undefined && unread.some(({ id }) => id > top)
  useEffect(() => {
    // With every answer, and not only the first one: that list may have been lost on its way.
    if (hasNewer) void refetch()
  }, [hasNewer, checkedAt, refetch])

  const failed = error && <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} />
  if (!data) {
    return failed || (
      <div className={cn(!isPage && 'p-4')}>
        <Loading />
      </div>
    )
  }
  const items = data.pages.flat()
  if (items.length === 0) {
    return (
      <div className={cn('flex justify-center px-4 py-10', isPage && 'flex-1 items-center')}>
        <EmptyState icon={Bell} tone="navy" title={t('notifications.empty')} description={t('notifications.emptyHint')} />
      </div>
    )
  }
  return (
    <div className={cn(isPage && 'shrink-0 overflow-hidden rounded-xl bg-card shadow-sm lg:max-w-3xl')}>
      {failed ||
        (hasNewer && isFetching && (
          <div role="status" aria-label={t('common.loading')} className="flex justify-center p-3">
            <LoaderCircle aria-hidden className="size-5 animate-spin text-muted-foreground" />
          </div>
        ))}
      <ul className={cn('divide-y divide-sand-200', failed && 'border-t border-sand-200')}>
        {items.map((item) => (
          <Line
            key={item.id}
            item={item}
            isNew={item.isNew || fresh.has(item.id)}
            now={now}
            onOpen={() => {
              onLeave?.()
              openNews(router, notificationPath(item, role))
            }}
          />
        ))}
      </ul>
      {hasNextPage && (
        <div className="border-t border-sand-200 p-3">
          <Button type="button" variant="secondary" block loading={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {t('common.loadMore')}
          </Button>
        </div>
      )}
    </div>
  )
}

/** What happened, the newest first. Whoever sees it has read it. */
export function NotificationList(props: NotificationListProps) {
  const { userId, role } = useNotifications()
  // The next account on this device starts with a list of its own.
  return userId && role ? <Lines key={userId} userId={userId} role={role} {...props} /> : null
}
